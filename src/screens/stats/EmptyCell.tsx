/** „—” widoczne; czytnik dostaje słowa zamiast pauzy (`sr-only`), nigdy „0 min”. */
export function EmptyCell({ dash, hidden }: { dash: string; hidden: string }) {
  return (
    <>
      <span aria-hidden="true">{dash}</span>
      <span className="sr-only">{hidden}</span>
    </>
  );
}
