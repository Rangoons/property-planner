import { Fragment, useState } from 'react';
import type { Id } from '../core/model';
import { useEditorQuery } from '../store';

/** Total room area of each level, then fence length and surface area in the yard, and the difference from a chosen plan. */
export function AreaSummary() {
  const plans = useEditorQuery((q) => q.plans());
  const activeId = useEditorQuery((q) => q.activePlan().id);
  const [chosen, setChosen] = useState<Id | null>(null);

  // Compare with the chosen plan, or by default the first other plan.
  const others = plans.filter((p) => p.id !== activeId);
  const compareId = others.some((p) => p.id === chosen) ? chosen : (others[0]?.id ?? null);
  const { levels, yard } = useEditorQuery((q) => q.areaSummary(compareId ?? undefined), [compareId]);

  return (
    <aside className="area-summary" aria-label="Area summary">
      <table>
        <tbody>
          {levels.map((level) => (
            <Fragment key={level.levelId}>
              <tr>
                <th scope="row">{level.name}</th>
                <td>{level.text}</td>
                {level.differenceText && <td className="area-difference">{level.differenceText}</td>}
              </tr>
              {level.deck && (
                <tr className="area-deck">
                  <th scope="row">{level.deck.label}</th>
                  <td />
                  {level.deck.differenceText && <td className="area-difference">{level.deck.differenceText}</td>}
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
        {yard.length > 0 && (
          <tbody className="area-yard">
            {yard.map((line) => (
              <tr key={`${line.kind}:${line.key}`}>
                <th scope="row">{line.name}</th>
                <td>{line.text}</td>
                {line.differenceText && <td className="area-difference">{line.differenceText}</td>}
              </tr>
            ))}
          </tbody>
        )}
      </table>
      {others.length > 0 && (
        <label>
          Compare with{' '}
          <select value={compareId ?? ''} onChange={(e) => setChosen(e.target.value)}>
            {others.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </aside>
  );
}
