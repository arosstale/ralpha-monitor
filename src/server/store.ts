import type { TrackerEvent } from "./types";

const MAX_EVENTS = 1000;

type Subscriber = (event: TrackerEvent) => void;

class EventStore {
  private events: TrackerEvent[] = [];
  private subscribers: Set<Subscriber> = new Set();

  addEvent(event: TrackerEvent): void {
    this.events.push(event);

    if (this.events.length > MAX_EVENTS) {
      this.events = this.events.slice(-MAX_EVENTS);
    }

    for (const subscriber of this.subscribers) {
      try {
        subscriber(event);
      } catch {
        this.subscribers.delete(subscriber);
      }
    }
  }

  subscribe(callback: Subscriber): () => void {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  }

  getEvents(): TrackerEvent[] {
    return [...this.events];
  }

  getRecentEvents(count: number): TrackerEvent[] {
    return this.events.slice(-count);
  }

  clear(): void {
    this.events = [];
  }

  getSubscriberCount(): number {
    return this.subscribers.size;
  }
}

export const eventStore = new EventStore();
