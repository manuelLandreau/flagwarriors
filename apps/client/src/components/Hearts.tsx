import { ARMY } from '@flagwarriors/shared';

export function Hearts({ count, label, enemy = false }: { count: number; label: string; enemy?: boolean }) {
  return (
    <div className={`hearts ${enemy ? 'is-enemy' : ''}`} title={`${label}: ${count}/${ARMY.warriors}`}>
      <span className="hearts-label">{label}</span>
      <span className="hearts-icons">
        {Array.from({ length: ARMY.warriors }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed-size decorative list
          <i key={i} className={`nes-icon is-small heart ${i < count ? '' : 'is-transparent'}`} />
        ))}
      </span>
    </div>
  );
}
