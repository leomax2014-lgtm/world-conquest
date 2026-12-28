// Minimaler Event-Verteiler; on() liefert eine Abmeldefunktion.
export class Emitter {
  #subs = new Map();
  on(type, fn) {
    if (!this.#subs.has(type)) this.#subs.set(type, new Set());
    this.#subs.get(type).add(fn);
    return () => this.#subs.get(type)?.delete(fn);
  }
  emit(type, data) { for (const fn of [...(this.#subs.get(type) ?? [])]) fn(data); }
  clear() { this.#subs.clear(); }
}
