import React, { useEffect, useRef, useState } from "react";
import { Check, Play, TriangleAlert, User } from "lucide-react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import { FormField } from "@/components/auth/FormField";
import { ServerError } from "@/components/auth/ServerError";
import { SubmitButton } from "@/components/auth/SubmitButton";
import { useSubmitPending } from "@/components/auth/useSubmitPending";
import {
  ADULT_PILL,
  ADULT_PILL_PLACE,
  ADULT_PILL_TICK,
  ADULT_PILL_TICK_ICON,
  CATEGORY_BOX,
  CATEGORY_CIRCLE,
  CATEGORY_GRID,
  CATEGORY_HEAD,
  CATEGORY_ICON,
  CATEGORY_NAME,
  CATEGORY_TILE,
  categoryLook,
} from "@/components/room/category-tiles";
import { useNickField } from "@/components/room/useNickField";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldDescription, FieldError, FieldGroup, FieldSet } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import type { Messages, UiLang } from "@/lib/i18n";
import { I18nProvider, useT } from "@/lib/i18n/react";
import { cn } from "@/lib/utils";
import { NICK_MAX_LENGTH, nickLength } from "@/lib/rooms/shared";

// Only id and name: the page passes them as props, so the question base itself never reaches the browser (lessons.md).
// The tiles' look and the icons: src/components/room/category-tiles.ts.
interface Category {
  id: string;
  name: string;
}

export interface CategoryChoice {
  on: boolean;
  adult: boolean;
}

// Starting state for /dev/room-states, which renders several forms on one page; the real page never sets it.
interface Preview {
  idPrefix: string;
  nick?: string;
  // The categories picked at the start; without it none is, as on the real page.
  picked?: readonly string[];
  // The categories whose 18+ is on at the start (shown only in a picked one); without it every 18+ is off.
  adult?: readonly string[];
  showErrors?: boolean;
  confirming?: boolean;
  pending?: boolean;
}

interface Props {
  categories: Category[];
  // The host's open room when guests are in it: "Nowa gra" closes it, so the form asks first.
  roomToClose?: { players: number } | null;
  serverError?: string | null;
  preview?: Preview;
}

interface FieldErrors {
  nick?: string;
  categories?: string;
}

function getFieldErrors(
  nick: string,
  choices: Record<string, CategoryChoice>,
  t: Messages["host"]["newGameForm"],
): FieldErrors {
  const errors: FieldErrors = {};
  const length = nickLength(nick);
  if (length === 0) {
    errors.nick = t.nickMissing;
  } else if (length > NICK_MAX_LENGTH) {
    errors.nick = t.nickTooLong(NICK_MAX_LENGTH);
  }
  if (!Object.values(choices).some((choice) => choice.on)) {
    errors.categories = t.categoriesMissing;
  }
  return errors;
}

// The shortcut over the categories (categories-unticked): it unpicks them all only when every one is picked, and
// picks them all otherwise.
export function allCategoriesPicked(choices: Record<string, CategoryChoice>): boolean {
  const all = Object.values(choices);
  return all.length > 0 && all.every((choice) => choice.on);
}

// Every category picked or none. Each one's 18+ stays as it was, as when a single category is unpicked and picked
// again: the shortcut itself never turns 18+ on.
export function pickAllCategories(
  choices: Record<string, CategoryChoice>,
  on: boolean,
): Record<string, CategoryChoice> {
  return Object.fromEntries(Object.entries(choices).map(([id, choice]) => [id, { ...choice, on }]));
}

interface AdultPillProps {
  id: string;
  // The category's id, posted as "adult" while the pill is on.
  value: string;
  checked: boolean;
  disabled: boolean;
  onCheckedChange?: (checked: boolean) => void;
  // The visible word ("18+") and, for a screen reader, which category it is in.
  text: string;
  spoken: string;
  className?: string;
}

// A category's 18+ (category-tiles.ts, ADULT_PILL): a Radix checkbox drawn as a pill, with no label of its own (its
// name is its own words, "18+ w kategorii X") and without data-slot="checkbox", so the error's focus never lands on
// it. Props only, so /dev/ui-kitchen-sink draws it without an island. In a form Radix adds the hidden input that posts
// name and value; a disabled pill posts nothing.
export function AdultPill({ id, value, checked, disabled, onCheckedChange, text, spoken, className }: AdultPillProps) {
  return (
    <CheckboxPrimitive.Root
      id={id}
      name="adult"
      value={value}
      checked={checked}
      disabled={disabled}
      onCheckedChange={(state) => onCheckedChange?.(state === true)}
      className={cn(ADULT_PILL, className)}
    >
      <CheckboxPrimitive.Indicator className={ADULT_PILL_TICK}>
        <Check aria-hidden="true" strokeWidth={3} className={ADULT_PILL_TICK_ICON} />
      </CheckboxPrimitive.Indicator>
      {text}
      <span className="sr-only"> {spoken}</span>
    </CheckboxPrimitive.Root>
  );
}

// The island's root: the page's language (lang, from Astro.locals.lang) for the dictionary of its whole tree.
export default function NewGameForm({ lang, ...props }: Props & { lang: UiLang }) {
  return (
    <I18nProvider lang={lang}>
      <NewGameFormContent {...props} />
    </I18nProvider>
  );
}

function NewGameFormContent({ categories, roomToClose, serverError, preview }: Props) {
  const t = useT();
  const texts = t.host.newGameForm;
  const formRef = useRef<HTMLFormElement>(null);
  // The host's remembered nick (S-14): creating a game never answers nick_taken, so only a preview goes without it.
  const [nick, setNick] = useNickField(preview?.nick ?? "", formRef, { enabled: !preview, suggest: true });
  // No category picked and 18+ off: the host picks the categories (Karol, 21.11.2026, categories-unticked), instead of
  // unpicking them from "all on", the default from the interview for S-02.
  const [choices, setChoices] = useState<Record<string, CategoryChoice>>(() =>
    Object.fromEntries(
      categories.map((category) => [
        category.id,
        {
          on: preview?.picked?.includes(category.id) ?? false,
          adult: preview?.adult?.includes(category.id) ?? false,
        },
      ]),
    ),
  );
  const [errors, setErrors] = useState<FieldErrors>(() =>
    preview?.showErrors ? getFieldErrors(nick, choices, texts) : {},
  );
  const [confirming, setConfirming] = useState(preview?.confirming ?? false);
  const [pending, setPending] = useSubmitPending(preview?.pending);
  const isPreview = Boolean(preview);
  const idPrefix = preview ? `${preview.idPrefix}-` : "";
  const length = nickLength(nick);

  // The warning replaces "Załóż grę"; focus moves to the button that confirms instead of falling to the page top.
  useEffect(() => {
    if (confirming && !isPreview) {
      formRef.current?.querySelector<HTMLButtonElement>('button[type="submit"]')?.focus();
    }
  }, [confirming, isPreview]);

  function clearError(field: keyof FieldErrors) {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  function setChoice(id: string, change: Partial<CategoryChoice>) {
    setChoices((prev) => ({ ...prev, [id]: { ...prev[id], ...change } }));
    clearError("categories");
  }

  const allPicked = allCategoriesPicked(choices);

  // The same button stays under the focus, only its word changes.
  function toggleAll() {
    setChoices((prev) => pickAllCategories(prev, !allCategoriesPicked(prev)));
    clearError("categories");
  }

  function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    const next = getFieldErrors(nick, choices, texts);
    setErrors(next);
    if (next.nick || next.categories) {
      e.preventDefault();
      // Send the user (and a screen reader) straight to the first broken field.
      const firstInvalid = next.nick ? '[name="nick"]' : '[data-slot="checkbox"]';
      e.currentTarget.querySelector<HTMLElement>(firstInvalid)?.focus();
      return;
    }
    if (roomToClose && !confirming) {
      // First click with guests in the open room: ask inside the form, no window.confirm.
      e.preventDefault();
      setConfirming(true);
      return;
    }
    // Fields stay enabled: disabled inputs would drop out of the posted form.
    setPending(true);
  }

  return (
    <form ref={formRef} method="POST" action="/api/rooms" onSubmit={handleSubmit} noValidate>
      <FieldGroup>
        <FormField
          id={`${idPrefix}nick`}
          name="nick"
          label={texts.nickLabel}
          value={nick}
          onChange={(v) => {
            setNick(v);
            clearError("nick");
          }}
          placeholder={texts.nickPlaceholder}
          error={errors.nick}
          hint={texts.nickHint(NICK_MAX_LENGTH)}
          icon={<User className="size-4" />}
          // On a laptop's wide card (category-tiles, L4) the field keeps about half of its width.
          className="@3xl/field-group:max-w-md"
          endContent={
            <span
              aria-hidden="true"
              className={cn(
                "text-xs tabular-nums",
                length > NICK_MAX_LENGTH ? "text-destructive" : "text-muted-foreground",
              )}
            >
              {length}/{NICK_MAX_LENGTH}
            </span>
          }
        />

        {/* A <legend> must be the fieldset's first child and is laid out outside its box, so the shortcut beside the
            heading gets a row of its own, and the row's text names the group instead (Karol's W1, categories-unticked).
            The shortcut is a plain button, never a submit one, and has no name, so the form posts only categories. */}
        <FieldSet className="gap-3" aria-labelledby={`${idPrefix}categories-heading`}>
          <div className="flex items-center justify-between gap-2">
            <span id={`${idPrefix}categories-heading`} className="text-sm font-medium">
              {texts.categoriesHeading}
            </span>
            <Button type="button" variant="link" size="sm" className="-my-1.5 -mr-3" onClick={toggleAll}>
              {allPicked ? texts.unpickAll : texts.pickAll}
            </Button>
          </div>
          <FieldDescription>{texts.categoriesHint}</FieldDescription>
          {/* A tile per category (category-tiles.ts): the checkbox first, so Tab goes "category → its 18+" and the
              error's focus lands on the first category; the label, the name alone, stretched over the whole tile;
              the icon hidden from a screen reader, so the checkbox's name is the category's name alone. */}
          <ul className={CATEGORY_GRID}>
            {categories.map((category) => {
              const choice = choices[category.id];
              const categoryId = `${idPrefix}category-${category.id}`;
              const look = categoryLook(category.id);
              const Icon = look?.icon;
              return (
                <li key={category.id} className={CATEGORY_TILE}>
                  <Checkbox
                    id={categoryId}
                    name="category"
                    value={category.id}
                    checked={choice.on}
                    onCheckedChange={(checked) => {
                      setChoice(category.id, { on: checked === true });
                    }}
                    aria-invalid={errors.categories ? true : undefined}
                    data-category=""
                    className={CATEGORY_BOX}
                  />
                  <div className={CATEGORY_HEAD}>
                    <span aria-hidden="true" className={cn(CATEGORY_CIRCLE, look?.tone)}>
                      {Icon && <Icon className={CATEGORY_ICON} />}
                    </span>
                    <Label htmlFor={categoryId} className={CATEGORY_NAME}>
                      {category.name}
                    </Label>
                  </div>
                  {/* Off while the category is off; a disabled checkbox is not posted either. */}
                  <AdultPill
                    id={`${idPrefix}adult-${category.id}`}
                    value={category.id}
                    checked={choice.on && choice.adult}
                    disabled={!choice.on}
                    onCheckedChange={(checked) => {
                      setChoice(category.id, { adult: checked });
                    }}
                    text={texts.adult}
                    spoken={texts.adultIn(category.name)}
                    className={ADULT_PILL_PLACE}
                  />
                </li>
              );
            })}
          </ul>
          {errors.categories && <FieldError>{errors.categories}</FieldError>}
        </FieldSet>

        <ServerError message={serverError} />

        {confirming && roomToClose ? (
          <div className="flex flex-col gap-3">
            <Alert>
              <TriangleAlert />
              {/* The title may wrap: on a phone a one-line clamp cut off "zamknięty", the word that matters. */}
              <AlertTitle className="line-clamp-none">
                {texts.closeRoomTitle(t.common.players(roomToClose.players))}
              </AlertTitle>
              <AlertDescription>{texts.closeRoomText}</AlertDescription>
            </Alert>
            {/* A hidden field and not the button's value: the button disables itself on submit, and a disabled
                submitter drops its name and value from the post. */}
            <input type="hidden" name="confirm_close" value="1" />
            <SubmitButton pending={pending} pendingText={texts.creating} icon={<Play className="size-4" />}>
              {texts.closeAndCreate}
            </SubmitButton>
            <Button
              type="button"
              variant="ghost"
              disabled={pending}
              onClick={() => {
                setConfirming(false);
              }}
            >
              {texts.cancel}
            </Button>
          </div>
        ) : (
          <SubmitButton pending={pending} pendingText={texts.creating} icon={<Play className="size-4" />}>
            {texts.create}
          </SubmitButton>
        )}
      </FieldGroup>
    </form>
  );
}
