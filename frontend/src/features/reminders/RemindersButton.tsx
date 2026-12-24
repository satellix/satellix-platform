/*
 * Gumb "My reminders" v zgornji vrstici. Samo odpre ali zapre predal; seznam se nalozi sele,
 * ko je predal odprt, da zapiranje in odpiranje strani ne posilja nepotrebnih zahtevkov.
 */
import { Bell } from "lucide-react";
import { useUi } from "@/state/ui";

export function RemindersButton() {
  const open = useUi((state) => state.remindersOpen);
  const setOpen = useUi((state) => state.setRemindersOpen);
  return (
    <button
      type="button"
      className={`btn h-10 bg-space-800/80 backdrop-blur ${open ? "border-accent/50 text-accent" : ""}`}
      onClick={() => setOpen(!open)}
      aria-haspopup="dialog"
      aria-expanded={open}
    >
      <Bell size={15} aria-hidden />
      <span className="max-[900px]:sr-only">My reminders</span>
    </button>
  );
}
