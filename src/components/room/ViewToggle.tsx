import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// The game's view toggle, one component for "Koło | Paski" over the reveal's result (RoundReveal) and "Kafelki | Lista"
// over the voting's lists (voting-two-columns), so both look and behave the same: a group named for a screen reader,
// one pill per view with an icon and a word, aria-pressed on the shown one. It only shows the choice and reports a new
// one; the room's screen keeps it (RoomScreen), so it survives the next question.

// A pill around the pills, as every button of the game (game-restyle). /dev/ui-kitchen-sink draws the same look.
export const VIEW_TOGGLE_FRAME = "inline-flex gap-0.5 rounded-full border p-0.5";
// The text of a pill that is not pressed, quieter than the pressed one's.
export const VIEW_TOGGLE_IDLE = "text-muted-foreground";

// The variant of buttonVariants (src/components/ui/button.tsx) for a pill: filled when pressed, transparent otherwise.
export function viewToggleVariant(pressed: boolean): "secondary" | "ghost" {
  return pressed ? "secondary" : "ghost";
}

export interface ViewToggleOption<T extends string> {
  value: T;
  Icon: LucideIcon;
  // The view's name from the dictionary, shown next to its icon.
  text: string;
}

interface Props<T extends string> {
  // The group's name for a screen reader, from the dictionary.
  label: string;
  // The views in the order they stand.
  options: readonly ViewToggleOption<T>[];
  // The view shown now.
  value: T;
  onChange: (next: T) => void;
}

export function ViewToggle<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <div role="group" aria-label={label} className={VIEW_TOGGLE_FRAME}>
      {options.map(({ value: option, Icon, text }) => (
        <Button
          key={option}
          type="button"
          size="sm"
          variant={viewToggleVariant(value === option)}
          aria-pressed={value === option}
          className={cn(value !== option && VIEW_TOGGLE_IDLE)}
          onClick={() => {
            onChange(option);
          }}
        >
          <Icon />
          {text}
        </Button>
      ))}
    </div>
  );
}
