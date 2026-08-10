import { useMemo } from "react";
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoiceDescription,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "@/components/ui/questionnaire";
import { useStore } from "../store";
import { Column } from "./Column";
import { optionLabel, type AskQuestion } from "../lib/protocol";

/** `ask_user` — the engine is SUSPENDED on this until an answer arrives, so the card
 *  owns the screen until it is submitted.
 *
 * Response shape depends on the ask type (`answer_result` in tools/ask.py):
 *   single  → the answer string verbatim
 *   grouped → a JSON object string keyed by `header || question`
 * Sending the wrong one is not an error, the answers are simply dropped — hence the
 * explicit branch rather than one generic path.
 *
 * A choice's VALUE is its label: the backend treats the label as the answer value
 * everywhere (buttons, pills, resolutions). */
export function QuestionCard() {
  const data = useStore((s) => s.question);
  const answer = useStore((s) => s.answer);

  // A grouped ask also mirrors its first entry into the flat fields; normalize to one list.
  const questions: AskQuestion[] = useMemo(() => {
    if (!data) return [];
    if (data.questions?.length) return data.questions;
    return [
      {
        question: data.question,
        header: data.header,
        options: data.options ?? [],
        allow_text: data.allow_text ?? true,
        multi: data.multi ?? false,
      },
    ];
  }, [data]);

  const items = useMemo(
    () =>
      questions.map((q, i) => ({
        name: `q${i}`,
        required: true,
        // `multiple` is a prop on QuestionnaireItem — the items array only carries
        // {name, required, choices, disabled}, so passing it here did nothing.
        multi: q.multi,
        prompt: q.question,
        description: q.header ?? "",
        choices: q.options.map((o) => {
          const label = optionLabel(o);
          const meta = typeof o === "string" ? null : o;
          return { value: label, label, description: meta?.description ?? "" };
        }),
        allowText: q.allow_text,
      })),
    [questions],
  );

  if (!data) return null;

  // Defensive: the engine is SUSPENDED on this call. If the payload carries nothing we
  // can render, an empty card would look like a hang — offer a way to unblock it.
  const usable = questions.some((q) => q.question.trim().length > 0);
  if (!usable) {
    return (
      <div className="shrink-0 border-t border-line bg-brand-soft px-6 py-3">
        <div className="mx-auto flex max-w-3xl items-center gap-3 text-xs">
          <span className="text-brand-strong">
            agent 提了一个无法显示的问题（内容为空）
          </span>
          <button
            onClick={() => answer("")}
            className="rounded-md border border-line px-2 py-1 text-dim hover:text-ink"
          >
            跳过
          </button>
        </div>
      </div>
    );
  }
  const grouped = Boolean(data.questions?.length);
  const multi = items.length > 1;

  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    // A `multiple` item yields repeated entries under one name; join them the way the
    // backend's own surfaces do.
    const valueOf = (i: number) =>
      form.getAll(`q${i}`).map(String).filter(Boolean).join(", ");

    if (!grouped) return answer(valueOf(0));
    const out: Record<string, string> = {};
    questions.forEach((q, i) => {
      out[q.header || q.question] = valueOf(i);
    });
    answer(JSON.stringify(out));
  };

  return (
    // A bottom sheet over the composer rather than another block in the column.
    // The composer is locked while a question is pending anyway, so covering it costs
    // nothing and stops the transcript from being shoved off screen by a long option
    // list. `absolute` (not `fixed`) keeps it inside <main>, clear of the sidebar.
    <div className="absolute inset-x-0 bottom-0 z-30 animate-sheet-up">
      <Column>
        {/* Questionnaire IS the <form> (its props extend form props). Wrapping it in
            another one nests forms, which is invalid HTML: the parser closes the outer
            form early, the submit button binds to the wrong element, and the answers
            never leave the page. */}
        <Questionnaire
          items={items}
          onSubmit={onSubmit}
          className="mb-5 overflow-hidden rounded-2xl border border-line bg-paper shadow-[0_-2px_24px_rgba(38,58,67,0.10)]"
        >
            <div className="flex items-baseline gap-2 border-b border-line px-4 py-2.5">
              <span className="text-[13px] font-medium">需要你回答</span>
              {multi && (
                <span className="text-[11px] text-subtle">共 {items.length} 个问题</span>
              )}
              <div className="flex-1" />
              <button
                type="button"
                onClick={() => answer("")}
                className="text-[11px] text-subtle transition-colors hover:text-dim"
              >
                跳过
              </button>
            </div>

            <div className="max-h-[46vh] overflow-y-auto px-4 py-3">
              {items.map((item) => (
                <QuestionnaireItem
                  key={item.name}
                  name={item.name}
                  required
                  multiple={item.multi}
                >
                  {item.description && (
                    <QuestionnaireDescription className="order-first mb-1 text-[11px] tracking-wider text-subtle uppercase">
                      {item.description}
                    </QuestionnaireDescription>
                  )}
                  <QuestionnaireTitle className="text-sm leading-5 font-medium">
                    {item.prompt}
                  </QuestionnaireTitle>
                  <QuestionnaireChoices className="mt-2.5 gap-1.5">
                    {item.choices.map((c) => (
                      <QuestionnaireChoice
                        key={c.value}
                        value={c.value}
                        className="min-h-0 rounded-lg px-3 py-2 text-[13px]"
                      >
                        <span>{c.label}</span>
                        {c.description && (
                          <QuestionnaireChoiceDescription className="text-[11px]">
                            {c.description}
                          </QuestionnaireChoiceDescription>
                        )}
                      </QuestionnaireChoice>
                    ))}
                    {item.allowText && (
                      <QuestionnaireInput
                        aria-label="自己填写"
                        placeholder={item.choices.length ? "或者自己写…" : "输入回答…"}
                      />
                    )}
                  </QuestionnaireChoices>
                </QuestionnaireItem>
              ))}
            </div>

            <QuestionnaireActions className="border-t border-line px-4 py-2.5">
              {multi && (
                <QuestionnairePrevious variant="ghost" size="sm">
                  上一个
                </QuestionnairePrevious>
              )}
              {multi && (
                <QuestionnaireNext variant="outline" size="sm">
                  下一个
                </QuestionnaireNext>
              )}
              <QuestionnaireSubmit size="sm">提交</QuestionnaireSubmit>
            </QuestionnaireActions>
        </Questionnaire>
      </Column>
    </div>
  );
}
