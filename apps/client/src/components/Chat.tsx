import { CHAT_MAX_LENGTH } from '@flagwarriors/shared';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import type { ChatLine } from '../game/controller';
import { useT } from '../i18n/useT';

interface Props {
  lines: ChatLine[];
  onSend: (text: string) => void;
  onClose: () => void;
}

export function Chat({ lines, onSend, onClose }: Props) {
  const t = useT();
  const [text, setText] = useState('');
  const list = useRef<HTMLDivElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll down on every new line
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, [lines.length]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSend(text);
    setText('');
  };

  return (
    <section className="nes-container is-rounded with-title chat" aria-label={t('chatTitle')}>
      <p className="title">{t('chatTitle')}</p>
      <button type="button" className="chat-close" aria-label={t('back')} onClick={onClose}>
        ×
      </button>
      <div className="chat-lines" ref={list}>
        {lines.map((line) => (
          <div key={`${line.at}-${line.mine}`} className={`chat-line ${line.mine ? 'is-mine' : ''}`}>
            <div className={`nes-balloon ${line.mine ? 'from-right' : 'from-left'}`}>
              <p>{line.text}</p>
            </div>
          </div>
        ))}
      </div>
      <form className="chat-form" onSubmit={submit}>
        <input
          className="nes-input"
          value={text}
          maxLength={CHAT_MAX_LENGTH}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('chatPlaceholder')}
          aria-label={t('chatPlaceholder')}
        />
        <button type="submit" className="nes-btn is-primary">
          {t('send')}
        </button>
      </form>
    </section>
  );
}
