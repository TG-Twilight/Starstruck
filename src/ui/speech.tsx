import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '../i18n';
import { line, located, story, tokenOpen } from '../store';

const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** Role-playing-game dialogue: types itself out, click to hurry it along or move on. */
export function Speech() {
  const c = t.value;
  const lines = story.value;
  const at = Math.min(line.value, lines.length - 1);
  const current = lines[at]!;
  const [shown, setShown] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const chars = [...current.text];
  const complete = shown >= chars.length;

  useEffect(() => {
    if (calm.matches) return setShown(Infinity);
    setShown(0);
    const timer = setInterval(() => setShown((n) => n + 1), 34);
    return () => clearInterval(timer);
  }, [current.text]);

  const last = at === lines.length - 1;
  const advance = () => {
    located.value = null;
    if (!complete) setShown(Infinity);
    else if (!last) line.value = at + 1;
    else line.value = 0;
  };

  return (
    <div class="speech frame" ref={box}>
      <p class="pixel" aria-hidden="true">
        {chars.slice(0, shown).join('')}
        <span class="unsaid">{chars.slice(shown).join('')}</span>
      </p>
      <p class="sr" aria-live="polite">
        {current.text}
      </p>
      <div class="speech-foot">
        <span class="pips" aria-hidden="true">
          {lines.map((_, i) => (
            <i class={i <= at ? 'on' : ''} />
          ))}
        </span>
        {current.invite && complete && (
          <button class="btn primary small" onClick={() => (tokenOpen.value = true)}>
            {c.light}
          </button>
        )}
        <button class="btn small next" onClick={advance}>
          {last && complete ? '↺' : c.next}
          {last && complete ? <span class="sr">{c.replay}</span> : <span aria-hidden="true"> ▸</span>}
        </button>
      </div>
    </div>
  );
}
