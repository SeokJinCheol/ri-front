import Sources from '@/components/molecules/chat-sources';
import { useServiceList } from '@/hooks/use-service-list';
import { useIndices } from '@/hooks/use-indices';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Copy, FlaskConical, Loader2, Play, RotateCcw, Sparkles } from 'lucide-react';
import { Button } from '@/components/atoms/button';
import { Select } from '@/components/atoms/select';
import { useAuth } from '@/providers/auth-provider';
import { useLocale } from '@/providers/locale-provider';
import { useProjectStore } from '@/stores/use-project-store';
import { apiError } from '@/lib/api';
import {
    listPlaygroundModels,
    listPlaygroundHistory,
    getPlaygroundHistory,
    type PlaygroundHistory,
    runPlayground,
    type PlaygroundModel,
    type PlaygroundAnswer,
} from '@/api/playground';

const fieldClass =
    'w-full rounded-lg border border-input bg-background p-3 text-sm leading-6 outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

function Playground({ project, email }: { project: string; email: string }) {
    const { t } = useLocale();
    const [models, setModels] = useState<PlaygroundModel[]>([]);
    const [modelId, setModelId] = useState('');
    const [loading, setLoading] = useState(true);
    const [refresh, setRefresh] = useState(0);
    const [loadError, setLoadError] = useState('');
    const [localError, setLocalError] = useState('');
    const [instructions, setInstructions] = useState('');
    const [question, setQuestion] = useState('');
    const [tokens, setTokens] = useState('512');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [result, setResult] = useState<PlaygroundAnswer | null>(null);
    const [sentQuestion, setSentQuestion] = useState('');
    const [copyStatus, setCopyStatus] = useState('');
    const request = useRef<AbortController | null>(null);
    const {
        services,
        loading: servicesLoading,
        error: servicesError,
        reload: reloadServices,
    } = useServiceList(project, email);
    const { indices, loading: indicesLoading, error: indicesError } = useIndices(project, refresh);
    const [serviceId, setServiceId] = useState('');
    const [indexIds, setIndexIds] = useState<string[]>([]);
    const availableIndices = indices.filter((index) => index.service_id === serviceId);
    const validScope =
        !serviceId ||
        (!servicesLoading &&
            !indicesLoading &&
            !servicesError &&
            !indicesError &&
            services.some((service) => service.id === serviceId) &&
            indexIds.length > 0 &&
            indexIds.every((id) => availableIndices.some((index) => index.id === id)));
    const [history, setHistory] = useState<PlaygroundHistory[]>([]);
    const [historyLoading, setHistoryLoading] = useState(true);
    const [historyError, setHistoryError] = useState('');
    const [historyRefresh, setHistoryRefresh] = useState(0);
    const pending = useRef<{ signature: string; id: string } | null>(null);
    const selected = models.find((model) => model.id === modelId);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setLoadError('');
        setLocalError('');
        void listPlaygroundModels(project, email, controller.signal)
            .then((data) => {
                if (controller.signal.aborted) return;
                setModels(data.models);
                setLocalError(data.local_error);
                setModelId((previous) =>
                    data.models.some((model) => model.id === previous)
                        ? previous
                        : ((
                              data.models.find((model) => model.model === 'qwen2.5:7b') ??
                              data.models[0]
                          )?.id ?? ''));
            })
            .catch((cause: unknown) => {
                if (!controller.signal.aborted) setLoadError(apiError(cause));
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [project, email, refresh]);

    useEffect(() => () => request.current?.abort(), []);

    useEffect(() => {
        const controller = new AbortController();
        setHistoryLoading(true);
        setHistoryError('');
        void listPlaygroundHistory(project, email, controller.signal)
            .then((items) => {
                if (!controller.signal.aborted) setHistory(items);
            })
            .catch((cause: unknown) => {
                if (!controller.signal.aborted) setHistoryError(apiError(cause));
            })
            .finally(() => {
                if (!controller.signal.aborted) setHistoryLoading(false);
            });
        return () => controller.abort();
    }, [project, email, historyRefresh]);

    async function openHistory(id: string) {
        if (request.current) return;
        const controller = new AbortController();
        request.current = controller;
        setBusy(true);
        setError('');
        setCopyStatus('');
        setResult(null);
        try {
            const item = await getPlaygroundHistory(project, email, id, controller.signal);
            if (controller.signal.aborted) return;
            setResult(item);
            setSentQuestion(item.question);
            setQuestion(item.question);
            setServiceId(item.service_id ?? '');
            setIndexIds(item.index_ids);
            setModelId(item.model_id);
            setInstructions(item.instructions);
            setTokens(String(item.max_output_tokens));
            pending.current = null;
        } catch (cause) {
            if (!controller.signal.aborted) setError(apiError(cause));
        } finally {
            if (!controller.signal.aborted) setBusy(false);
            request.current = null;
        }
    }

    function statusLabel(status: PlaygroundAnswer['status']) {
        if (status === 'processing') return t('playground.generating');
        if (status === 'failed') return t('playground.historyFailed');
        if (status === 'no_sources') return t('playground.noSources');
        if (status === 'insufficient_evidence') return t('playground.insufficient');
        if (status === 'unavailable') return t('playground.unavailable');
        return t('playground.completed');
    }

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (request.current || !selected || !question.trim() || loading || !validScope) return;
        const controller = new AbortController();
        request.current = controller;
        setBusy(true);
        setError('');
        setResult(null);
        setCopyStatus('');
        setSentQuestion(question.trim());
        const input = {
            model_id: modelId,
            question: question.trim(),
            instructions: instructions.trim(),
            max_output_tokens: Number(tokens),
            service_id: serviceId || null,
            index_ids: indexIds,
        };
        const signature = JSON.stringify(input);
        if (pending.current?.signature !== signature) {
            const bytes = crypto.getRandomValues(new Uint8Array(16));
            bytes[6] = (bytes[6] & 15) | 64;
            bytes[8] = (bytes[8] & 63) | 128;
            const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
            pending.current = {
                signature,
                id: `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`,
            };
        }
        try {
            const answer = await runPlayground(
                project,
                email,
                { ...input, client_request_id: pending.current.id },
                controller.signal,
            );
            if (!controller.signal.aborted) {
                setResult(answer);
                pending.current = null;
            }
        } catch (cause) {
            if (!controller.signal.aborted) setError(apiError(cause));
        } finally {
            if (!controller.signal.aborted) {
                setBusy(false);
                setHistoryRefresh((value) => value + 1);
            }
            request.current = null;
        }
    }

    async function copy() {
        if (!result) return;
        try {
            await navigator.clipboard.writeText(result.answer);
            setCopyStatus(t('playground.copied'));
        } catch {
            setCopyStatus(t('playground.copyFailed'));
        }
    }

    return (
        <div className="mx-auto max-w-7xl space-y-6 pb-6">
            <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-5 pt-2">
                <div className="space-y-2">
                    <div className="flex items-center gap-2 text-primary">
                        <FlaskConical className="size-5" />
                        <span className="text-xs font-semibold tracking-widest">
                            PLAYGROUND
                        </span>
                    </div>
                    <h1 className="text-2xl font-semibold tracking-tight">
                        {
                            t('playground.title')
                        }
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        {
                            t('playground.description')
                        }
                    </p>
                </div>
                <span
                    className="rounded-full border bg-muted/40 px-3 py-1 text-xs text-muted-foreground"
                >
                    {
                        t('playground.singleTurn')
                    }
                </span>
            </header>
            <form
                onSubmit={ submit }
                className="grid items-start gap-5 lg:grid-cols-[300px_minmax(0,1fr)]"
            >
                <aside className="space-y-5 rounded-xl border bg-card p-5 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="font-semibold">
                            {
                                t('playground.settings')
                            }
                        </h2>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={ loading || busy }
                            onClick={ () => setRefresh((value) => value + 1) }
                        >
                            {
                                t('playground.refresh')
                            }
                        </Button>
                    </div>
                    <div className="space-y-3 border-b pb-5">
                        <label
                            htmlFor="playground-service"
                            className="text-sm font-medium"
                        >
                            {
                                t('playground.searchScope')
                            }
                        </label>
                        <Select
                            id="playground-service"
                            value={ serviceId }
                            disabled={ busy || servicesLoading }
                            onValueChange={
                                (value) => {
                                    setServiceId(value);
                                    setIndexIds([]);
                                    setResult(null);
                                    setError('');
                                    setCopyStatus('');
                                }
                            }
                        >
                            <option value="">
                                {
                                    t('playground.direct')
                                }
                            </option>
                            {
                                services.map((service) => (
                                    <option
                                        key={ service.id }
                                        value={ service.id }
                                    >
                                        {
                                            service.name
                                        }
                                    </option>
                                ))
                            }
                        </Select>
                        {
                            servicesLoading && (
                                <p
                                    role="status"
                                    className="text-xs text-muted-foreground"
                                >
                                    {
                                        t('playground.scopeLoading')
                                    }
                                </p>
                            )
                        }
                        {
                            servicesError && (
                                <div
                                    role="alert"
                                    className="text-sm text-destructive"
                                >
                                    {
                                        servicesError
                                    }
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        onClick={ reloadServices }
                                    >
                                        {
                                            t('playground.refresh')
                                        }
                                    </Button>
                                </div>
                            )
                        }
                        {
                            serviceId && (
                                <fieldset
                                    disabled={ busy || indicesLoading }
                                    className="space-y-2"
                                >
                                    <legend className="mb-2 text-sm font-medium">
                                        {
                                            t('playground.searchIndices')
                                        }
                                    </legend>
                                    {
                                        indicesLoading ? (
                                            (
                                                <p
                                                    role="status"
                                                    className="text-xs"
                                                >
                                                    {
                                                        t('playground.scopeLoading')
                                                    }
                                                </p>
                                            )
                                        ) : indicesError ? (
                                            (
                                                <p
                                                    role="alert"
                                                    className="text-xs text-destructive"
                                                >
                                                    {
                                                        indicesError
                                                    }
                                                </p>
                                            )
                                        ) : availableIndices.length === 0 ? (
                                            (
                                                <p className="text-xs text-muted-foreground">
                                                    {
                                                        t('playground.noIndices')
                                                    }
                                                </p>
                                            )
                                        ) : (
                                            (
                                                <div className="max-h-48 space-y-2 overflow-auto">
                                                    {
                                                        availableIndices.map((index) => (
                                                            <label
                                                                key={ index.id }
                                                                className="flex cursor-pointer items-start gap-2 rounded-md border p-2 text-sm"
                                                            >
                                                                <input
                                                                    type="checkbox"
                                                                    className="mt-1"
                                                                    checked={
                                                                        indexIds.includes(index.id)
                                                                    }
                                                                    onChange={
                                                                        (event) => {
                                                                            setIndexIds((
                                                                                previous,
                                                                            ) =>
                                                                                event.target.checked
                                                                                    ? [
                                                                                          ...previous,
                                                                                          index.id,
                                                                                      ]
                                                                                    : previous.filter(
                                                                                          (id) =>
                                                                                              id !==
                                                                                              index.id,
                                                                                      ));
                                                                            setResult(null);
                                                                            setCopyStatus('');
                                                                        }
                                                                    }
                                                                />
                                                                <span
                                                                    className="min-w-0 break-words"
                                                                >
                                                                    {
                                                                        index.name
                                                                    }
                                                                    <span
                                                                        className="block text-xs text-muted-foreground"
                                                                    >
                                                                        {
                                                                            t(
                                                                                'playground.documentCount',
                                                                                {
                                                                                    count: index.document_count,
                                                                                },
                                                                            )
                                                                        }
                                                                    </span>
                                                                </span>
                                                            </label>
                                                        ))
                                                    }
                                                </div>
                                            )
                                        )
                                    }
                                    {
                                        !validScope && !indicesLoading && (
                                            <p className="text-xs text-muted-foreground">
                                                {
                                                    t('playground.chooseIndices')
                                                }
                                            </p>
                                        )
                                    }
                                </fieldset>
                            )
                        }
                    </div>
                    <div className="space-y-2">
                        <label
                            htmlFor="playground-model"
                            className="text-sm font-medium"
                        >
                            {
                                t('playground.model')
                            }
                        </label>
                        <Select
                            id="playground-model"
                            value={ modelId }
                            onValueChange={
                                (value) => {
                                    if (value) setModelId(value);
                                }
                            }
                            disabled={ loading || busy || !!loadError }
                        >
                            <option value="">
                                {
                                    loading ? t('playground.loading') : t('playground.selectModel')
                                }
                            </option>
                            {
                                models.map((model) => (
                                    <option
                                        key={ model.id }
                                        value={ model.id }
                                    >
                                        {
                                            model.name
                                        }
                                    </option>
                                ))
                            }
                        </Select>
                        {
                            selected && (
                                <p className="break-all text-xs text-muted-foreground">
                                    {
                                        selected.provider === 'ollama' ? 'Ollama' : 'OpenAI'
                                    }
                                    { ' ' }
                                    ·
                                    { ' ' }
                                    {
                                        selected.model
                                    }
                                    { ' ' }
                                    ·
                                    { ' ' }
                                    {
                                        selected.source === 'installed'
                                            ? t('playground.installed')
                                            : t('playground.registered')
                                    }
                                </p>
                            )
                        }
                        {
                            loadError && (
                                <p
                                    role="alert"
                                    className="text-sm text-destructive"
                                >
                                    {
                                        loadError
                                    }
                                </p>
                            )
                        }
                        {
                            localError && (
                                <p
                                    role="status"
                                    className="text-xs text-muted-foreground"
                                >
                                    {
                                        localError
                                    }
                                </p>
                            )
                        }
                        {
                            !loading && !loadError && models.length === 0 && (
                                <p className="text-sm text-muted-foreground">
                                    {
                                        t('playground.noModels')
                                    }
                                </p>
                            )
                        }
                        {
                            selected?.provider === 'openai' && (
                                <p className="text-xs text-muted-foreground">
                                    {
                                        t('playground.external')
                                    }
                                </p>
                            )
                        }
                    </div>
                    <div className="space-y-2">
                        <label
                            htmlFor="playground-instructions"
                            className="text-sm font-medium"
                        >
                            {
                                t('playground.instructions')
                            }
                        </label>
                        <textarea
                            id="playground-instructions"
                            rows={ 7 }
                            maxLength={ 2000 }
                            disabled={ busy }
                            className={ fieldClass }
                            value={ instructions }
                            onChange={ (event) => setInstructions(event.target.value) }
                            placeholder={ t('playground.instructionsPlaceholder') }
                        />
                        <p className="text-xs text-muted-foreground">
                            {
                                t('playground.instructionsHelp')
                            }
                        </p>
                    </div>
                    <div className="space-y-2">
                        <label
                            htmlFor="playground-tokens"
                            className="text-sm font-medium"
                        >
                            {
                                t('playground.tokens')
                            }
                        </label>
                        <Select
                            id="playground-tokens"
                            value={ tokens }
                            onValueChange={ setTokens }
                            disabled={ busy }
                        >
                            {
                                ['128', '512', '1024', '2048', '4096'].map((value) => (
                                    <option
                                        key={ value }
                                        value={ value }
                                    >
                                        {
                                            value
                                        }
                                    </option>
                                ))
                            }
                        </Select>
                        <p className="text-xs text-muted-foreground">
                            {
                                t('playground.tokensHelp')
                            }
                        </p>
                    </div>
                    <p className="border-t pt-4 text-xs leading-5 text-muted-foreground">
                        {
                            t('playground.note')
                        }
                    </p>
                </aside>
                <div className="min-w-0 space-y-5">
                    <section className="space-y-3 rounded-xl border bg-card p-5 shadow-sm">
                        <div className="flex items-center justify-between">
                            <label
                                htmlFor="playground-question"
                                className="font-semibold"
                            >
                                {
                                    t('playground.question')
                                }
                            </label>
                            <span className="text-xs tabular-nums text-muted-foreground">
                                {
                                    question.length.toLocaleString()
                                }
                                { ' ' }
                                / 4,000
                            </span>
                        </div>
                        <textarea
                            id="playground-question"
                            rows={ 5 }
                            required
                            maxLength={ 4000 }
                            disabled={ busy }
                            className={ fieldClass + ' resize-y' }
                            value={ question }
                            onChange={ (event) => setQuestion(event.target.value) }
                            placeholder={ t('playground.questionPlaceholder') }
                        />
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <Button
                                type="button"
                                variant="ghost"
                                disabled={ busy }
                                onClick={
                                    () => {
                                        setQuestion('');
                                        setResult(null);
                                        setSentQuestion('');
                                        setError('');
                                        setCopyStatus('');
                                        pending.current = null;
                                    }
                                }
                            >
                                <RotateCcw className="size-4" />
                                {
                                    t('playground.reset')
                                }
                            </Button>
                            <Button
                                type="submit"
                                disabled={
                                    busy ||
                                    loading ||
                                    !!loadError ||
                                    !selected ||
                                    !question.trim() ||
                                    !validScope
                                }
                            >
                                {
                                    busy ? (
                                        <Loader2 className="size-4 animate-spin" />
                                    ) : (
                                        <Play className="size-4" />
                                    )
                                }
                                {
                                    busy ? t('playground.generating') : t('playground.run')
                                }
                            </Button>
                        </div>
                    </section>
                    <section
                        aria-busy={ busy }
                        className="min-h-72 rounded-xl border bg-card shadow-sm"
                    >
                        <div
                            className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3"
                        >
                            <h2 className="font-semibold">
                                {
                                    t('playground.answer')
                                }
                            </h2>
                            {
                                result && (
                                    <div className="flex flex-wrap items-center gap-3">
                                        <span className="break-all text-xs text-muted-foreground">
                                            {
                                                result.model
                                            }
                                            { ' ' }
                                            ·
                                            { ' ' }
                                            {
                                                t('playground.elapsed', {
                                                    seconds: (result.elapsed_ms / 1000).toFixed(1),
                                                })
                                            }
                                        </span>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            onClick={ () => void copy() }
                                        >
                                            <Copy className="size-4" />
                                            {
                                                t('playground.copy')
                                            }
                                        </Button>
                                    </div>
                                )
                            }
                        </div>
                        {
                            busy ? (
                                (
                                    <div
                                        role="status"
                                        className="flex min-h-56 flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground"
                                    >
                                        <Loader2 className="size-6 animate-spin text-primary" />
                                        <p>
                                            {
                                                t('playground.wait')
                                            }
                                        </p>
                                    </div>
                                )
                            ) : error ? (
                                (
                                    <div
                                        role="alert"
                                        className="p-5 text-sm text-destructive"
                                    >
                                        {
                                            error
                                        }
                                    </div>
                                )
                            ) : result ? (
                                (
                                    <div className="space-y-4 p-5">
                                        <p
                                            role="status"
                                            className="text-xs text-muted-foreground"
                                        >
                                            {
                                                statusLabel(result.status)
                                            }
                                            { ' ' }
                                            ·
                                            { ' ' }
                                            {
                                                new Date(result.created_at).toLocaleString()
                                            }
                                        </p>
                                        {
                                            result.status === 'processing' && (
                                                <p className="text-sm text-muted-foreground">
                                                    {
                                                        t('playground.historyProcessing')
                                                    }
                                                </p>
                                            )
                                        }
                                        <p
                                            className="whitespace-pre-wrap break-words border-l-2 pl-3 text-sm text-muted-foreground"
                                        >
                                            {
                                                sentQuestion
                                            }
                                        </p>
                                        <div
                                            className="whitespace-pre-wrap break-words text-sm leading-7"
                                        >
                                            {
                                                result.answer
                                            }
                                        </div>
                                        <Sources sources={ result.citations } />
                                    </div>
                                )
                            ) : (
                                (
                                    <div
                                        className="flex min-h-56 flex-col items-center justify-center gap-3 p-6 text-center"
                                    >
                                        <Sparkles className="size-7 text-primary/60" />
                                        <p className="font-medium">
                                            {
                                                t('playground.empty')
                                            }
                                        </p>
                                        <p
                                            className="max-w-sm text-sm leading-6 text-muted-foreground"
                                        >
                                            {
                                                t('playground.emptyHelp')
                                            }
                                        </p>
                                    </div>
                                )
                            )
                        }
                        {
                            copyStatus && (
                                <p
                                    role="status"
                                    className="px-5 pb-4 text-xs text-muted-foreground"
                                >
                                    {
                                        copyStatus
                                    }
                                </p>
                            )
                        }
                    </section>
                    <section className="rounded-xl border bg-card p-5 shadow-sm">
                        <div className="flex items-center justify-between gap-2">
                            <div>
                                <h2 className="font-semibold">
                                    {
                                        t('playground.history')
                                    }
                                </h2>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    {
                                        t('playground.historyHelp')
                                    }
                                </p>
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={ busy || historyLoading }
                                onClick={ () => setHistoryRefresh((value) => value + 1) }
                            >
                                {
                                    t('playground.refresh')
                                }
                            </Button>
                        </div>
                        {
                            historyLoading ? (
                                (
                                    <p
                                        role="status"
                                        className="mt-4 text-sm text-muted-foreground"
                                    >
                                        {
                                            t('playground.historyLoading')
                                        }
                                    </p>
                                )
                            ) : historyError ? (
                                (
                                    <p
                                        role="alert"
                                        className="mt-4 text-sm text-destructive"
                                    >
                                        {
                                            historyError
                                        }
                                    </p>
                                )
                            ) : history.length === 0 ? (
                                (
                                    <p className="mt-4 text-sm text-muted-foreground">
                                        {
                                            t('playground.historyEmpty')
                                        }
                                    </p>
                                )
                            ) : (
                                (
                                    <ul className="mt-4 max-h-80 space-y-2 overflow-auto">
                                        {
                                            history.map((item) => (
                                                <li key={ item.id }>
                                                    <button
                                                        type="button"
                                                        disabled={ busy }
                                                        aria-current={
                                                            result?.id === item.id
                                                                ? 'true'
                                                                : undefined
                                                        }
                                                        onClick={ () => void openHistory(item.id) }
                                                        className="w-full rounded-lg border p-3 text-left transition-colors hover:bg-accent aria-[current=true]:border-primary disabled:opacity-50"
                                                    >
                                                        <span
                                                            className="block truncate text-sm font-medium"
                                                        >
                                                            {
                                                                item.question
                                                            }
                                                        </span>
                                                        <span
                                                            className="mt-1 block text-xs text-muted-foreground"
                                                        >
                                                            {
                                                                new Date(
                                                                    item.created_at,
                                                                ).toLocaleString()
                                                            }
                                                            { ' ' }
                                                            ·
                                                            { ' ' }
                                                            {
                                                                item.model || t('playground.model')
                                                            }
                                                            { ' ' }
                                                            ·
                                                            { ' ' }
                                                            {
                                                                statusLabel(item.status)
                                                            }
                                                            { ' ' }
                                                            ·
                                                            { ' ' }
                                                            {
                                                                item.service_id
                                                                    ? t('playground.documentMode')
                                                                    : t('playground.direct')
                                                            }
                                                        </span>
                                                    </button>
                                                </li>
                                            ))
                                        }
                                    </ul>
                                )
                            )
                        }
                    </section>
                </div>
            </form>
        </div>
    );
}

export default function PlaygroundPage() {
    const { user } = useAuth();
    const project = useProjectStore((state) => state.selectedProjectId);
    return project && user ? (
        <Playground
            key={ `${project}:${user.email}` }
            project={ project }
            email={ user.email }
        />
    ) : null;
}
