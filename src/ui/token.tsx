import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { num, t } from '../i18n';
import { callRoll, forget, roll, sky, stopRoll, token, tokenOpen } from '../store';

function tokenUrl(owner: string, repo: string) {
  const q = new URLSearchParams({
    name: `Starstruck ${repo}`.slice(0, 40),
    description: `List stargazers of ${owner}/${repo}`,
    target_name: owner,
    expires_in: '1',
    contents: 'write',
  });
  return `https://github.com/settings/personal-access-tokens/new?${q}`;
}

export function TokenDialog() {
  const c = t.value;
  const ref = useRef<HTMLDialogElement>(null);
  const draft = useSignal(token.value);
  const error = useSignal<string | null>(null);
  const forgotten = useSignal(false);
  const { id, fullName } = sky.value;
  const busy = roll.value.step === 'listing' || roll.value.step === 'waiting';

  useEffect(() => ref.current?.showModal(), []);

  const start = async (e: Event) => {
    e.preventDefault();
    token.value = draft.value.trim();
    error.value = null;
    error.value = await callRoll();
  };

  return (
    <dialog
      class="frame sheet"
      ref={ref}
      aria-labelledby="token-title"
      onClose={() => {
        if (busy) stopRoll();
        tokenOpen.value = false;
      }}
    >
      <header>
        <h2 id="token-title" class="pixel">
          {c.token.title}
        </h2>
        <button class="btn small" onClick={() => ref.current?.close()}>
          {c.close}
        </button>
      </header>
      <p>{c.token.why}</p>
      <form onSubmit={(e) => void start(e)}>
        <ol class="steps">
          <li>
            <b>{c.token.step1}</b>
            <p>
              <a class="btn small" href={tokenUrl(id.owner, id.name)} target="_blank" rel="noreferrer">
                {c.token.step1Link} ↗
              </a>
            </p>
            <p>{c.token.step1Detail(fullName)}</p>
            <p class="fine">{c.token.step1Write}</p>
          </li>
          <li>
            <b>{c.token.step2}</b>
            <input
              class="token"
              type="password"
              aria-label={c.token.label}
              aria-invalid={error.value !== null}
              autocomplete="off"
              spellcheck={false}
              placeholder="github_pat_…"
              value={draft.value}
              onInput={(e) => (draft.value = e.currentTarget.value)}
            />
          </li>
        </ol>
        {error.value && (
          <p class="bad" role="alert">
            {error.value}
          </p>
        )}
        <div class="sheet-foot">
          <button class="btn primary" type="submit" disabled={busy || !draft.value.trim()}>
            {roll.value.step === 'listing' ? c.roll.listing(num(roll.value.found)) : c.token.start}
          </button>
          <button
            type="button"
            class="link"
            onClick={() =>
              void forget().then(() => {
                draft.value = '';
                forgotten.value = true;
              })
            }
          >
            {forgotten.value ? c.token.forgotten : c.token.forget}
          </button>
        </div>
        <p class="fine">{c.token.safe}</p>
      </form>
    </dialog>
  );
}
