"use client";

import { DEFAULT_GAME_VALUES } from "@/lib/constants/defaults";
import type { LocalDatabase, LocalGame } from "@/types/local";

const DATABASE_NAME = "fued-local";
const DATABASE_VERSION = 1;
const STORE_NAME = "state";
const STATE_KEY = "database";
const CHANGE_EVENT = "fued:local-database-change";
const CHANNEL_NAME = "fued-local-database";

const EMPTY_DATABASE: LocalDatabase = { version: 1, games: [] };

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Unable to open local storage."));
  });
}

async function readState(): Promise<LocalDatabase> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).get(STATE_KEY);

    request.onsuccess = () => {
      database.close();
      const result = request.result as LocalDatabase | undefined;
      resolve(result?.version === 1 ? result : structuredClone(EMPTY_DATABASE));
    };
    request.onerror = () => {
      database.close();
      reject(request.error ?? new Error("Unable to read local games."));
    };
  });
}

async function writeState(state: LocalDatabase) {
  const database = await openDatabase();

  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(state, STATE_KEY);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Unable to save local games."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Unable to save local games."));
  });

  database.close();
  window.dispatchEvent(new Event(CHANGE_EVENT));
  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.postMessage({ changedAt: new Date().toISOString() });
  channel.close();
}

export function createBlankGame(): LocalGame {
  const now = new Date().toISOString();

  return {
    id: crypto.randomUUID(),
    title: DEFAULT_GAME_VALUES.title,
    showTeamNames: DEFAULT_GAME_VALUES.showTeamNames,
    showScores: DEFAULT_GAME_VALUES.showScores,
    team1Name: DEFAULT_GAME_VALUES.team1Name,
    team2Name: DEFAULT_GAME_VALUES.team2Name,
    brandPrimaryColor: DEFAULT_GAME_VALUES.brandPrimaryColor,
    brandSecondaryColor: DEFAULT_GAME_VALUES.brandSecondaryColor,
    brandAccentColor: DEFAULT_GAME_VALUES.brandAccentColor,
    brandBackgroundColor: DEFAULT_GAME_VALUES.brandBackgroundColor,
    logoUrl: null,
    pregameUrl: null,
    postgameUrl: null,
    boards: [],
    createdAt: now,
    updatedAt: now,
  };
}

export async function getLocalDatabase() {
  return readState();
}

export async function getLocalGame(gameId: string) {
  const state = await readState();
  return state.games.find((game) => game.id === gameId) ?? null;
}

export async function addLocalGame(game = createBlankGame()) {
  const state = await readState();
  await writeState({ ...state, games: [...state.games, game] });
  return game;
}

export async function saveLocalGame(game: LocalGame) {
  const state = await readState();
  const nextGame = { ...game, updatedAt: new Date().toISOString() };
  const existingIndex = state.games.findIndex((item) => item.id === game.id);
  const games = [...state.games];

  if (existingIndex >= 0) {
    games[existingIndex] = nextGame;
  } else {
    games.push(nextGame);
  }

  await writeState({ ...state, games });
  return nextGame;
}

export async function deleteLocalGame(gameId: string) {
  const state = await readState();
  await writeState({ ...state, games: state.games.filter((game) => game.id !== gameId) });
}

export async function duplicateLocalGame(gameId: string) {
  const original = await getLocalGame(gameId);
  if (!original) {
    throw new Error("Game not found.");
  }

  const now = new Date().toISOString();
  const duplicate: LocalGame = {
    ...structuredClone(original),
    id: crypto.randomUUID(),
    title: `${original.title} Copy`,
    boards: original.boards.map((board) => ({
      ...board,
      id: crypto.randomUUID(),
      answers: board.answers.map((answer) => ({ ...answer, id: crypto.randomUUID() })),
    })),
    createdAt: now,
    updatedAt: now,
  };

  return addLocalGame(duplicate);
}

export async function replaceLocalDatabase(input: unknown) {
  const candidate = input as Partial<LocalDatabase>;
  if (candidate.version !== 1 || !Array.isArray(candidate.games)) {
    throw new Error("This is not a valid Fued local backup.");
  }
  await writeState({ version: 1, games: candidate.games as LocalGame[] });
}

export function subscribeToLocalDatabase(callback: () => void) {
  const localHandler = () => callback();
  window.addEventListener(CHANGE_EVENT, localHandler);

  const channel = new BroadcastChannel(CHANNEL_NAME);
  channel.addEventListener("message", callback);

  return () => {
    window.removeEventListener(CHANGE_EVENT, localHandler);
    channel.close();
  };
}

export function fileToDataUrl(file: File): Promise<string> {
  if (!file.type.match(/^image\/(png|jpeg|webp)$/)) {
    return Promise.reject(new Error("Choose a PNG, JPG, or WebP image."));
  }
  if (file.size > 10 * 1024 * 1024) {
    return Promise.reject(new Error("Images must be 10MB or smaller."));
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Unable to read image."));
    reader.readAsDataURL(file);
  });
}
