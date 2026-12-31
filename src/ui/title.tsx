import { useSignal } from '@preact/signals';
import wordmark from '../assets/wordmark.png';
import { parseRepo } from '../core/repo';
import { num, t } from '../i18n';
import { demo, loading, open, openDemo, problem } from '../store';

export function Title() {
  const c = t.value;
  const value = useSignal('');
  const busy = loading.value !== null;

  const submit = (e: Event) => {
    e.preventDefault();
    const id = parseRepo(value.value);
    if (id) void open(id);
    else problem.value = c.badInput;
  };

  return (
    <main class="title">
      <h1>
        <img src={wordmark} width={465} height={53} alt="Starstruck" />
        <span class="pixel">{c.tagline}</span>
      </h1>
      <form class="ask" onSubmit={submit}>
        <label class="field">
          <span class="prefix" aria-hidden="true">
            github.com/
          </span>
          <input
            aria-label={c.inputLabel}
            aria-describedby="ask-note"
            aria-invalid={problem.value !== null}
            placeholder={c.placeholder}
            value={value.value}
            onInput={(e) => {
              value.value = e.currentTarget.value;
              problem.value = null;
            }}
            autocomplete="off"
            autocapitalize="off"
            spellcheck={false}
            enterkeyhint="go"
          />
        </label>
        <button class="btn primary" type="submit" disabled={busy}>
          {busy ? c.going : c.go}
        </button>
        <p id="ask-note" class={problem.value ? 'note bad' : 'note'} role={problem.value ? 'alert' : undefined}>
          {problem.value ?? (
            <>
              {c.nowShowing(demo.fullName, num(demo.facts.total))}{' '}
              <button type="button" class="link" onClick={() => openDemo()}>
                {c.lookCloser}
              </button>
            </>
          )}
        </p>
      </form>
    </main>
  );
}
