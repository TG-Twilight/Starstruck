import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import wordmark from '../assets/wordmark.png';
import { lang, t } from '../i18n';
import { makePoster } from '../poster';
import { posterOpen, sky } from '../store';
import { save } from './save';

export function PosterDialog() {
  const c = t.value;
  const ref = useRef<HTMLDialogElement>(null);
  const image = useSignal<{ url: string; blob: Blob } | null>(null);

  useEffect(() => {
    ref.current?.showModal();
    let url: string | null = null;
    let gone = false;
    void makePoster(sky.value, lang.value, { yaw: 0.55, pitch: 0.92 }, wordmark).then((blob) => {
      if (gone) return;
      url = URL.createObjectURL(blob);
      image.value = { url, blob };
    });
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, []);

  return (
    <dialog class="frame sheet poster" ref={ref} aria-label={c.poster_.title} onClose={() => (posterOpen.value = false)}>
      <header>
        <h2 class="pixel">{c.poster_.title}</h2>
        <button class="btn small" onClick={() => ref.current?.close()}>
          {c.close}
        </button>
      </header>
      {image.value ? <img src={image.value.url} width={1080} height={1440} alt={sky.value.fullName} /> : <p class="making">{c.poster_.making}</p>}
      <button
        class="btn primary wide"
        disabled={!image.value}
        onClick={() => image.value && save(`${sky.value.fullName.replace('/', '_')}_Starstruck.png`, image.value.blob, 'image/png')}
      >
        {c.poster_.save}
      </button>
    </dialog>
  );
}
