import { useQuery } from '@tanstack/react-query';

import { fetchPageImage } from './pages';

/**
 * An image a reply or a page names by its Ensemble file (`ensemble://file/<id>`,
 * a Hub `/files/<id>` link): the file's bytes as a data URI, read with the
 * signed-in key (`GET /api/documents/:id/original`, through Pages'
 * `fetchPageImage`). Mock mode has no files, so it fails and the image says so.
 */
export const markdownImageKeys = {
  all: ['markdown-image'] as const,
  file: (fileId: string) => [...markdownImageKeys.all, fileId] as const,
};

export function useMarkdownImage(fileId: string | null) {
  return useQuery({
    queryKey: markdownImageKeys.file(fileId ?? ''),
    enabled: Boolean(fileId),
    queryFn: () => fetchPageImage(fileId!),
    // A file's bytes do not change under its id.
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
}
