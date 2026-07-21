"use client";

import type { DisplayPayload } from "@/types/display";
import type { LocalDisplayMessage } from "@/types/local";

const CHANNEL_NAME = "fued-local-display";
const DATABASE_NAME = "fued-local-display";
const DATABASE_VERSION = 1;
const STORE_NAME = "payloads";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Unable to open the local display channel."));
  });
}

export async function publishLocalDisplay(token: string, payload: DisplayPayload) {
  const message: LocalDisplayMessage = {
    token,
    payload,
    updatedAt: new Date().toISOString(),
  };

  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(message, token);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Unable to update the local display."));
  });
  database.close();

  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.postMessage(message);
  channel.close();
}

export async function readLocalDisplay(token: string): Promise<DisplayPayload | null> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).get(token);
    request.onsuccess = () => {
      database.close();
      resolve((request.result as LocalDisplayMessage | undefined)?.payload ?? null);
    };
    request.onerror = () => {
      database.close();
      reject(request.error ?? new Error("Unable to read the local display."));
    };
  });
}

export function subscribeToLocalDisplay(
  token: string,
  callback: (payload: DisplayPayload) => void,
) {
  const channel = new BroadcastChannel(CHANNEL_NAME);
  const messageHandler = (event: MessageEvent<LocalDisplayMessage>) => {
    if (event.data.token === token) {
      callback(event.data.payload);
    }
  };
  channel.addEventListener("message", messageHandler);

  return () => {
    channel.close();
  };
}
