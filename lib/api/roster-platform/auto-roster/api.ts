/** Auto-roster endpoints. Numbers are the ones in api-spec/02 §3.5. */
import { rosterPost, rosterGet, rosterPut } from "../common/client";
import { registerMockLoader } from "../common/mockServer";
import type * as T from "./types";

registerMockLoader(() => import("./mock"));

const runs = "/roster/auto-roster/runs";
export const createRun = (body: T.CreateRun) => rosterPost<T.AutoRosterRun>(runs, body); // 30
export const searchRuns = (stationCode: string | null) => rosterPost<T.AutoRosterRun[]>(`${runs}/search`, { stationCode, page: 1, perPage: 100 }); // 31
export const getRun = (id: number) => rosterGet<T.AutoRosterRun>(`${runs}/${id}`); // 32
export const validateRun = (id: number) => rosterPost<T.AutoRosterRun>(`${runs}/${id}/validate`, {}); // 33
export const saveWeights = (id: number, body: { rowVersion: number; softWeights: { ruleId: number; weight: number }[] }) => rosterPut<T.AutoRosterRun>(`${runs}/${id}/weights`, body); // 34
export const computeRun = (id: number, rowVersion: number) => rosterPost<T.AutoRosterRun>(`${runs}/${id}/compute`, { rowVersion, timeLimitSec: 300 }); // 35
export const cancelRun = (id: number) => rosterPost<T.AutoRosterRun>(`${runs}/${id}/cancel`, {}); // 36
export const getRunResult = (id: number) => rosterGet<T.RunResult>(`${runs}/${id}/result`); // 37
export const searchRunChanges = (id: number) => rosterPost<T.RunChange[]>(`${runs}/${id}/changes/search`, { page: 1, perPage: 1000 }); // 38
export const acceptRun = (id: number, body: T.AcceptRun) => rosterPost<T.AcceptResult>(`${runs}/${id}/accept`, body); // 39
