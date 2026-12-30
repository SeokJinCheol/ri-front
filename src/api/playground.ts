import { api } from '@/lib/api';
import type { Citation } from '@/api/chat';

export interface PlaygroundModel {
    id: string;
    name: string;
    model: string;
    provider: 'ollama' | 'openai';
    source: 'installed' | 'registered';
}

export interface PlaygroundAnswer {
    id: string;
    question: string;
    created_at: string;
    status:
        | 'processing'
        | 'failed'
        | 'completed'
        | 'no_sources'
        | 'insufficient_evidence'
        | 'unavailable';
    model_id: string;
    instructions: string;
    max_output_tokens: number;
    service_id: string | null;
    index_ids: string[];
    citations: Citation[];
    answer: string;
    model: string;
    provider: string;
    elapsed_ms: number;
}

const options = (email: string, signal: AbortSignal) => ({
    headers: { 'X-User-Email': email },
    signal,
    timeout: 450000,
});

export async function listPlaygroundModels(project: string, email: string, signal: AbortSignal) {
    return (
        await api.get<{ models: PlaygroundModel[]; local_error: string }>(
            `/projects/${project}/playground/models`,
            options(email, signal),
        )
    ).data;
}

export async function runPlayground(
    project: string,
    email: string,
    payload: {
        model_id: string;
        question: string;
        instructions: string;
        max_output_tokens: number;
        service_id: string | null;
        index_ids: string[];
        client_request_id: string;
    },
    signal: AbortSignal,
) {
    return (
        await api.post<PlaygroundAnswer>(
            `/projects/${project}/playground/responses`,
            payload,
            options(email, signal),
        )
    ).data;
}

export type PlaygroundHistory = Pick<
    PlaygroundAnswer,
    'id' | 'question' | 'created_at' | 'model' | 'service_id' | 'status'
>;

export async function listPlaygroundHistory(project: string, email: string, signal: AbortSignal) {
    return (
        await api.get<PlaygroundHistory[]>(
            `/projects/${project}/playground/history`,
            options(email, signal),
        )
    ).data;
}

export async function getPlaygroundHistory(
    project: string,
    email: string,
    id: string,
    signal: AbortSignal,
) {
    return (
        await api.get<PlaygroundAnswer>(
            `/projects/${project}/playground/history/${id}`,
            options(email, signal),
        )
    ).data;
}
