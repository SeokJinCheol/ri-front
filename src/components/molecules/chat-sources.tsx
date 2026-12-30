import { Link } from 'react-router-dom';
import { FileText } from 'lucide-react';
import { Button } from '@/components/atoms/button';
import { useLocale } from '@/providers/locale-provider';
import type { Citation } from '@/api/chat';

export default function Sources({ sources }: { sources: Citation[] }) {
    const { t } = useLocale();
    return (
        <div className="mt-4 space-y-2">
            {
                sources.map((source) => (
                    <details
                        key={ `${source.document_id}:${source.chunk_index}` }
                        className="rounded-lg border bg-background p-3"
                    >
                        <summary className="cursor-pointer text-sm">
                            <span className="font-medium">
                                [
                                {
                                    source.number
                                }
                                ]
                                { ' ' }
                                {
                                    source.filename
                                }
                            </span>
                            <span className="ml-2 text-muted-foreground">
                                {
                                    t('pages.chat.index.001', { v0: source.chunk_index + 1 })
                                }
                            </span>
                        </summary>
                        {
                            source.needs_reprocessing && (
                                <p className="mt-2 text-sm text-amber-600 dark:text-amber-400">
                                    {
                                        t('index.policy.sourceWarning')
                                    }
                                </p>
                            )
                        }
                        {
                            source.available ? (
                                (
                                    <>
                                        <p
                                            className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed"
                                        >
                                            {
                                                source.content
                                            }
                                        </p>
                                        <Button
                                            asChild
                                            variant="link"
                                            className="px-0"
                                        >
                                            <Link to={ `/documents/${source.document_id}` }>
                                                <FileText />
                                                {
                                                    t('pages.chat.index.002')
                                                }
                                            </Link>
                                        </Button>
                                    </>
                                )
                            ) : (
                                (
                                    <p className="mt-3 text-sm text-muted-foreground">
                                        {
                                            t('pages.chat.index.003')
                                        }
                                    </p>
                                )
                            )
                        }
                    </details>
                ))
            }
        </div>
    );
}
