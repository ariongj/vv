"use client";

import { KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { ShellIcon, ShellIconName } from "./ShellIcon";
import { ROLE_SWITCH_ID, roleHref, roleMeta, searchKey } from "./shellModules";
import { useModalOverlay } from "./useModalOverlay";

export type PaletteCommand = {
  id: string;
  group: string;
  label: string;
  hint?: string;
  keywords?: string;
  icon: ShellIconName;
  /** Pending items of a module, shown like the sidebar badge. */
  badge?: string;
  /** The module the person is already in. */
  current?: boolean;
  /** Listed only once something is typed, so a long list of items never pushes the modules and actions down. */
  searchOnly?: boolean;
  run: () => void;
};

/* Best match first; -1 when a word of the query is missing everywhere. */
function score(command: PaletteCommand, words: string[]) {
  const label = searchKey(command.label);
  const everything = `${label} ${searchKey(command.hint ?? "")} ${searchKey(command.keywords ?? "")}`;
  if (!words.every((word) => everything.includes(word))) return -1;
  const [first] = words;
  if (label.startsWith(first)) return 0;
  if (label.split(/\s+/).some((part) => part.startsWith(first))) return 1;
  if (label.includes(first)) return 2;
  return 3;
}

/*
 * The other roles of this staff account, read from the console's own role
 * switch when the palette opens. Its options are the roles the server granted,
 * so the palette never offers a role the account does not hold; outside the
 * console there is no switch and no role to offer.
 */
function roleCommands(): PaletteCommand[] {
  if (typeof document === "undefined") return [];
  const roleSwitch = document.getElementById(ROLE_SWITCH_ID);
  if (!(roleSwitch instanceof HTMLSelectElement)) return [];
  return Array.from(roleSwitch.options).flatMap((option) => {
    const meta = roleMeta(option.value);
    if (!meta || option.value === roleSwitch.value) return [];
    const name = option.text.trim();
    return [
      {
        id: `role-${option.value}`,
        group: "Rolet",
        label: `Kalo te roli ${name}`,
        hint: meta.hint,
        keywords: `${name} ${meta.keywords}`,
        icon: meta.icon,
        run: () => window.location.assign(roleHref(option.value)),
      },
    ];
  });
}

/*
 * The command palette: one field that jumps to any module, runs a shell
 * action or, in the console, switches to another role of the account. It is a
 * modal dialog built on the combobox pattern, so focus stays in the field
 * while the arrow keys move through the results.
 */
export function CommandPalette({ commands, onClose }: { commands: PaletteCommand[]; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const surface = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const baseId = useId();
  useModalOverlay(surface, onClose, field);
  // Read once: the roles do not change while the palette is open.
  const [roles] = useState(roleCommands);

  // Groups keep their order (modules, then the items a screen adds, then actions, then roles); inside a group the best
  // match leads.
  const groups = useMemo(() => {
    const words = searchKey(query).split(/\s+/).filter(Boolean);
    const byGroup = new Map<string, { command: PaletteCommand; rank: number }[]>();
    for (const command of [...commands, ...roles]) {
      if (command.searchOnly && !words.length) continue;
      const rank = words.length ? score(command, words) : 0;
      const members = byGroup.get(command.group) ?? [];
      if (rank >= 0) members.push({ command, rank });
      byGroup.set(command.group, members);
    }
    return Array.from(byGroup, ([name, members]) => ({
      name,
      items: members.sort((a, b) => a.rank - b.rank).map((member) => member.command),
    })).filter((group) => group.items.length);
  }, [commands, roles, query]);
  const results = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  const selected = results[Math.min(cursor, results.length - 1)];
  const optionId = (command: PaletteCommand) => `${baseId}-${command.id}`;
  const selectedId = selected ? optionId(selected) : undefined;

  useEffect(() => {
    if (selectedId) document.getElementById(selectedId)?.scrollIntoView({ block: "nearest" });
  }, [selectedId]);

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    const last = results.length - 1;
    const position = Math.min(cursor, last);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setCursor(position >= last ? 0 : position + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setCursor(position <= 0 ? last : position - 1);
    } else if (event.key === "Home" && results.length) {
      event.preventDefault();
      setCursor(0);
    } else if (event.key === "End" && results.length) {
      event.preventDefault();
      setCursor(last);
    } else if (event.key === "Enter") {
      event.preventDefault();
      selected?.run();
    }
  }

  return (
    <div className="palette-backdrop">
      <button
        className="overlay-dismiss"
        type="button"
        tabIndex={-1}
        aria-label="Mbyll kërkimin"
        onClick={onClose}
      />
      <div
        ref={surface}
        className="command-palette"
        role="dialog"
        aria-modal="true"
        aria-label="Kërko në platformë"
      >
        <div className="palette-field">
          <ShellIcon name="search" />
          <input
            ref={field}
            type="text"
            role="combobox"
            aria-label="Kërko module dhe veprime"
            aria-expanded="true"
            aria-controls={`${baseId}-results`}
            aria-activedescendant={selectedId}
            aria-autocomplete="list"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder="Kërko ose shko te…"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setCursor(0);
            }}
            onKeyDown={onKeyDown}
          />
          <button className="palette-close" type="button" aria-label="Mbyll kërkimin" onClick={onClose}>
            <kbd aria-hidden="true">Esc</kbd>
            <ShellIcon name="close" />
          </button>
        </div>
        <div className="palette-results" id={`${baseId}-results`} role="listbox" aria-label="Rezultatet">
          {groups.map((group) => (
            <div role="group" aria-labelledby={`${baseId}-${group.name}`} key={group.name}>
              <div className="palette-group" id={`${baseId}-${group.name}`} role="presentation">
                {group.name}
              </div>
              {group.items.map((command) => (
                <button
                  className="palette-option"
                  type="button"
                  id={optionId(command)}
                  role="option"
                  aria-selected={command === selected}
                  tabIndex={-1}
                  key={command.id}
                  onMouseMove={() => setCursor(results.indexOf(command))}
                  onClick={command.run}
                >
                  <ShellIcon name={command.icon} />
                  <span className="palette-option-text">
                    <strong>{command.label}</strong>
                    {command.hint ? <small>{command.hint}</small> : null}
                  </span>
                  {command.badge ? <span className="shell-badge">{command.badge}</span> : null}
                  {command.current ? <span className="palette-here">Këtu je</span> : null}
                  <span className="palette-enter" aria-hidden="true">
                    <ShellIcon name="enter" size={16} />
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
        <p className="palette-empty" role="status">
          {results.length ? "" : `Asgjë nuk përputhet me «${query.trim()}». Provo me emrin e një moduli.`}
        </p>
        <div className="palette-keys" aria-hidden="true">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> lëviz
          </span>
          <span>
            <kbd>Enter</kbd> hap
          </span>
          <span>
            <kbd>Esc</kbd> mbyll
          </span>
        </div>
      </div>
    </div>
  );
}
