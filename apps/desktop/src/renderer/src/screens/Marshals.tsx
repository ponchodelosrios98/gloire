import { MARSHALS } from '@gloire/core';
import { useStore } from '../lib/store';
import { MarshalCard } from '../components/MarshalCard';

export function Marshals() {
  const { state } = useStore();
  const owned = new Set(state.marshals);
  return (
    <div>
      <h2 className="title-h">
        THE MARSHALS <span>元帥 · {owned.size} / {MARSHALS.length} RECRUITED</span>
      </h2>
      <div className="marshals">
        {MARSHALS.map((m, i) => (
          <MarshalCard key={m.id} m={m} owned={owned.has(m.id)} index={i} />
        ))}
      </div>
    </div>
  );
}
