import { useLocale } from '@/providers/locale-provider';
import { Input } from '@/components/atoms/input';
import { Select } from '@/components/atoms/select';
import type { IndexPolicy } from '@/api/indices';

export const defaultPolicy: IndexPolicy = {
    document_type: 'general',
    chunk_strategy: 'paragraph',
    chunk_size: 800,
    chunk_overlap: 100,
    search_mode: 'hybrid',
};
const presets: Record<IndexPolicy['document_type'], IndexPolicy> = {
    general: { ...defaultPolicy, chunk_strategy: 'paragraph', search_mode: 'hybrid' },
    regulation: {
        ...defaultPolicy,
        document_type: 'regulation',
        chunk_strategy: 'section',
        search_mode: 'hybrid',
    },
    specification: {
        ...defaultPolicy,
        document_type: 'specification',
        chunk_strategy: 'paragraph',
        chunk_size: 1200,
        search_mode: 'hybrid',
    },
    manual: {
        ...defaultPolicy,
        document_type: 'manual',
        chunk_strategy: 'section',
        chunk_size: 1200,
        search_mode: 'hybrid',
    },
};

export function PolicyFields({
    value,
    onChange,
    disabled = false,
}: {
    value: IndexPolicy;
    onChange: (policy: IndexPolicy) => void;
    disabled?: boolean;
}) {
    const { t } = useLocale();
    return (
        <fieldset
            disabled={ disabled }
            className="space-y-4 rounded-lg border p-4"
        >
            <legend className="px-2 text-sm font-semibold">
                {
                    t('index.policy.title')
                }
            </legend>
            <label className="block space-y-2">
                <span>
                    {
                        t('index.policy.type')
                    }
                </span>
                <Select
                    value={ value.document_type }
                    onValueChange={
                        (type) => onChange(presets[type as IndexPolicy['document_type']])
                    }
                >
                    <option value="general">
                        {
                            t('index.policy.general')
                        }
                    </option>
                    <option value="regulation">
                        {
                            t('index.policy.regulation')
                        }
                    </option>
                    <option value="specification">
                        {
                            t('index.policy.specification')
                        }
                    </option>
                    <option value="manual">
                        {
                            t('index.policy.manual')
                        }
                    </option>
                </Select>
            </label>
            <p className="text-xs text-muted-foreground">
                {
                    t('index.policy.presetHint')
                }
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-2">
                    <span>
                        {
                            t('index.policy.chunkStrategy')
                        }
                    </span>
                    <Select
                        value={ value.chunk_strategy }
                        onValueChange={
                            (strategy) =>
                                onChange({
                                    ...value,
                                    chunk_strategy: strategy as IndexPolicy['chunk_strategy'],
                                })

                        }
                    >
                        <option value="fixed">
                            {
                                t('index.policy.fixed')
                            }
                        </option>
                        <option value="paragraph">
                            {
                                t('index.policy.paragraph')
                            }
                        </option>
                        <option value="section">
                            {
                                t('index.policy.section')
                            }
                        </option>
                    </Select>
                </label>
                <label className="block space-y-2">
                    <span>
                        {
                            t('index.policy.searchMode')
                        }
                    </span>
                    <Select
                        value={ value.search_mode }
                        onValueChange={
                            (mode) =>
                                onChange({
                                    ...value,
                                    search_mode: mode as IndexPolicy['search_mode'],
                                })

                        }
                    >
                        <option value="vector">
                            {
                                t('index.policy.vector')
                            }
                        </option>
                        <option value="hybrid">
                            {
                                t('index.policy.hybrid')
                            }
                        </option>
                    </Select>
                </label>
                <label className="block space-y-2">
                    <span>
                        {
                            t('index.policy.chunkSize')
                        }
                    </span>
                    <Input
                        type="number"
                        min={ 100 }
                        max={ 8000 }
                        step={ 1 }
                        required
                        value={ value.chunk_size }
                        onChange={
                            (event) =>
                                onChange({ ...value, chunk_size: Number(event.target.value) })

                        }
                    />
                </label>
                <label className="block space-y-2">
                    <span>
                        {
                            t('index.policy.overlap')
                        }
                    </span>
                    <Input
                        type="number"
                        min={ 0 }
                        max={ value.chunk_size - 1 }
                        step={ 1 }
                        required
                        value={ value.chunk_overlap }
                        onChange={
                            (event) =>
                                onChange({ ...value, chunk_overlap: Number(event.target.value) })

                        }
                    />
                </label>
            </div>
            <p className="text-xs text-muted-foreground">
                {
                    t('index.policy.effectHint')
                }
            </p>
        </fieldset>
    );
}

export function PolicySummary({ policy, version }: { policy: IndexPolicy; version: number }) {
    const { t } = useLocale();
    const types = {
        general: t('index.policy.general'),
        regulation: t('index.policy.regulation'),
        specification: t('index.policy.specification'),
        manual: t('index.policy.manual'),
    };
    const strategies = {
        fixed: t('index.policy.fixed'),
        paragraph: t('index.policy.paragraph'),
        section: t('index.policy.section'),
    };
    return (
        <p className="text-sm text-muted-foreground">
            {
                t('index.policy.summary', {
                    type: types[policy.document_type],
                    strategy: strategies[policy.chunk_strategy],
                    size: policy.chunk_size,
                    overlap: policy.chunk_overlap,
                    search:
                        policy.search_mode === 'hybrid'
                            ? t('index.policy.hybrid')
                            : t('index.policy.vector'),
                    version,
                })
            }
        </p>
    );
}
