/*
 * Ogrodje ene sekcije stranske plosce: naslov, znacka s statusno kodo in vsebina.
 * Sekcija je oznacena regija (aria-labelledby), da jo bralnik zaslona in testi najdejo po imenu.
 */
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

interface PanelSectionProps {
  /** Osnova za id naslova; mora biti edinstvena v plosci. */
  id: string;
  title: string;
  icon: LucideIcon;
  /** Znacka s statusno kodo ali drug kratek prikaz desno od naslova. */
  badge?: ReactNode;
  children: ReactNode;
}

export function PanelSection({ id, title, icon: Icon, badge, children }: PanelSectionProps) {
  const titleId = `${id}-title`;
  return (
    <section aria-labelledby={titleId} className="border-t border-line px-4 py-4">
      <div className="mb-3 flex min-h-[22px] items-center gap-2">
        <Icon size={14} className="text-accent" aria-hidden />
        <h3 id={titleId} className="section-title">
          {title}
        </h3>
        {badge !== undefined && <div className="ml-auto flex items-center gap-2">{badge}</div>}
      </div>
      {children}
    </section>
  );
}
