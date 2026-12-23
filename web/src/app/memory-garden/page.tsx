"use client";
import { GardenRecall } from "@/components/studio/GardenRecall";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sprout, Plus, ArrowRight, Trash2, Search, ChevronRight } from "lucide-react";
import {
  Studio,
  call,
  useItems,
  failure,
  useLesson,
  type Item,
} from "@/components/studio/Studio";
import s from "@/components/studio/studio.module.css";
import toast from "react-hot-toast";

function Plant({ uses }: { uses: number }) {
  return (
    <span className={s.plant} data-level={Math.min(uses, 3)} aria-hidden="true">
      <i />
      <i />
      <i />
      {uses > 0 && <b>✿</b>}
      {uses > 2 && <b>✿</b>}
      <em />
    </span>
  );
}

export default function Garden() {
  const { items, refresh, status } = useItems("memory");
  const [title, name] = useState(""),
    [text, write] = useState(""),
    [query, find] = useState("");
  const [entry, set] = useState<Item>();
  const [busy, wait] = useState(false);
  const guide = useLesson(2);
  const router = useRouter();
  const visible = items.filter((item) =>
    (item.title + " " + item.text).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const dirty = title !== (entry?.title || "") || text !== (entry?.text || "");
  function choose(item?: Item) {
    if (dirty && !window.confirm("Discard unsaved changes?")) return;
    set(item);
    name(item?.title || "");
    write(item?.text || "");
    if (!item) void guide.advance(0);
  }
  async function save() {
    if (!title.trim() || !text.trim() || busy) return;
    wait(true);
    try {
      const value = { ...entry, kind: "memory", title, text };
      if (entry) {
        await call("/items/" + entry.id, value, "PUT");
        set({ ...entry, title, text, version: entry.version + 1 });
      } else set(await call<Item>("/items", value));
      find("");
      await refresh();
      toast.success("Memory saved");
      await guide.advance(1);
    } catch (e) {
      failure(e);
    } finally {
      wait(false);
    }
  }
  async function remove() {
    if (!entry || !window.confirm("Permanently delete this memory?")) return;
    wait(true);
    try {
      await call(
        "/items/" + entry.id + "?version=" + entry.version,
        undefined,
        "DELETE",
      );
      set(undefined);
      name("");
      write("");
      await refresh();
    } catch (e) {
      failure(e);
    } finally {
      wait(false);
    }
  }
  async function reuse() {
    if (!entry || dirty || busy) return;
    wait(true);
    try {
      await call("/items/" + entry.id + "/use", {});
      await guide.advance(2);
      sessionStorage.setItem("orbii:canvas-text", entry.text);
      router.push("/air-canvas");
    } catch (e) {
      failure(e);
      wait(false);
    }
  }
  return (
    <Studio
      id={2}
      lesson={guide}
      busy={busy}
      hint="Swipe to browse plants. Thumbs up sends a saved note to Canvas. Palm starts a blank note."
      air={(a) => {
        if (a.swipe && !dirty && visible.length) {
          const i = visible.findIndex((v) => v.id === entry?.id);
          choose(
            visible[
              (i + (a.swipe === "left" ? -1 : 1) + visible.length) %
                visible.length
            ],
          );
        }
      }}
      pose={(p) => {
        if (p === "thumbs_up") void reuse();
        else if (!dirty) choose();
      }}
    >
      <GardenRecall revision={items.reduce((n,i)=>n+i.version,0)} onUsed={()=>void refresh()}/>
      <div className={s.grid}>
        <section className={s.card}>
          <div className={s.row}>
            <h2>
              {items.length} {items.length === 1 ? "memory" : "memories"}
            </h2>
            <button data-guide="0" disabled={busy} onClick={() => choose()}>
              <Plus />
              New memory
            </button>
          </div>
          <label className={s.search}>
            <Search />
            <input
              type="search"
              aria-label="Search memories"
              placeholder="Search titles and notes"
              value={query}
              onChange={(e) => find(e.target.value)}
            />
          </label>
          <div className={s.garden} data-lenis-prevent>
            {status ||
              (!visible.length ? (
                <div className={s.placeholder}>
                  <Sprout />
                  <b>{query ? "No matches" : "Plant your first memory"}</b>
                  <p>{query ? "Try a different word or clear the search." : "Write a note or save a result from Magic Lens."}</p>
                </div>
              ) : (
                visible.map((item) => (
                  <button
                    disabled={busy}
                    key={item.id}
                    aria-pressed={entry?.id === item.id}
                    onClick={() => choose(item)}
                  >
                    <span className={s.meadow}>
                      <Plant uses={item.uses} />
                    </span>
                    <span className={s.note}>
                      <small>
                        {["Seedling", "Budding", "Flowering", "Full bloom"][Math.min(item.uses, 3)]}
                        <span aria-hidden="true">{[1, 2, 3].map(n => (
                          <i key={n} data-grown={item.uses >= n} />
                        ))}</span>
                      </small>
                      <b>{item.title}</b>
                      <span>{item.text.slice(0, 240)}</span>
                      <small>{item.source} · {item.uses} {item.uses === 1 ? "use" : "uses"}</small>
                    </span>
                    <ChevronRight aria-hidden="true" />
                  </button>
                ))
              ))}
          </div>
          <p>
            Open a memory and choose “Use in Air Canvas” to grow it. Three uses bring it to full bloom.
          </p>
        </section>
        <section className={s.card}>
          <h2>{entry ? "Tend a memory" : "New memory"}</h2>
          {entry && (
            <p>
              From {entry.source} · {new Date(entry.created).toLocaleString()}
            </p>
          )}
          <div className={s.stack} data-guide="1">
            <input
              disabled={busy}
              aria-label="Memory title"
              maxLength={100}
              placeholder="Name your memory"
              value={title}
              onChange={(e) => name(e.target.value)}
            />
            <textarea
              disabled={busy}
              aria-label="Memory details"
              maxLength={12000}
              placeholder="A preference, useful passage or routine…"
              value={text}
              onChange={(e) => write(e.target.value)}
            />
            <button
              className={s.dark}
              onClick={save}
              disabled={busy || !dirty || !text.trim() || !title.trim()}
            >
              {entry ? "Save changes" : "Plant memory"}
            </button>
          </div>
          <div className={s.row}>
            <button
              data-guide="2"
              disabled={!entry || dirty || busy}
              onClick={reuse}
            >
              Use in Air Canvas <ArrowRight />
            </button>
            {entry && (
              <button disabled={busy} onClick={remove}>
                <Trash2 />
                Delete
              </button>
            )}
          </div>
        </section>
      </div>
    </Studio>
  );
}
