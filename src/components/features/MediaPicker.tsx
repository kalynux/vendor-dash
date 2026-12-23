// ─── Media Picker ─────────────────────────────────────────────────────────────
// The single source of truth for selecting files across the dashboard. Lists files
// from the File Management Service (flat, no folders) with server-side search,
// filtering and pagination, lets the user upload (button OR drag-and-drop from the
// OS), and returns the chosen `ApiFile[]` to the caller.
//
// Responsive: a centered Dialog on desktop, a bottom Sheet on mobile. Filters
// live in the shared bottom-sheet used by every list surface in the dashboard.

import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import {
  Check,
  Image as ImageIcon,
  Video,
  FileText,
  Music,
  Play,
  Upload,
  Grid3X3,
  List,
  Loader2,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Lock,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  FilterChips,
  FilterField,
  FilterSection,
  FilterSheet,
  SearchFilterBar,
} from '@/components/filters';
import { Skeleton } from '@/components/ui/skeleton';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

/** Local alias so module-level helpers can take the translator as a parameter. */
type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;
import { useIsMobile } from '@/hooks/use-mobile';
import { useApiError, useFormatters, useTranslation, type TranslationKey } from '@/i18n';
import { getUploadErrorMessage } from '@/lib/uploadErrors';
import { UploadSourceSheet } from '@/components/common/UploadSourceSheet';
import { nativeMediaAvailable } from '@/platform/media';
import {
  listFiles,
  acceptForKinds,
  uploadMediaWithProgress,
  validateMediaSelection,
  resolveFileUrl,
  fileDisplayState,
  kindFromMime,
} from '@/services/files.service';
import { isFileLibraryForbidden, useTeamContext } from '@/team/team-context';
import type {
  ApiFile,
  FileKind,
  FilePagination,
  FileListParams,
  FileSortField,
  MediaCategory,
} from '@/types/file.types';

interface MediaPickerProps {
  open: boolean;
  onClose: () => void;
  onSelect: (files: ApiFile[]) => void;
  multiple?: boolean;
  acceptedTypes?: FileKind[];
  maxFiles?: number;
  /** Ids already attached to the target — shown as "Added" and not re-selectable. */
  alreadySelectedIds?: string[];
}

const typeIcons: Record<FileKind, typeof ImageIcon> = {
  image: ImageIcon,
  video: Video,
  document: FileText,
  audio: Music,
};

const typeColors: Record<FileKind, string> = {
  image: 'bg-blue-500/10 text-blue-600',
  video: 'bg-purple-500/10 text-purple-600',
  document: 'bg-orange-500/10 text-orange-600',
  audio: 'bg-emerald-500/10 text-emerald-600',
};

const KIND_LABEL_KEYS: Record<FileKind, TranslationKey> = {
  image: 'media.filters.kind.image',
  video: 'media.filters.kind.video',
  document: 'media.filters.kind.document',
  audio: 'media.filters.kind.audio',
};

const PICKER_LIMIT = 24;
const MAX_FILES_PER_UPLOAD = 10;
const SEARCH_DEBOUNCE_MS = 300;

const ALL_KINDS: FileKind[] = ['image', 'video', 'document', 'audio'];

type SortValue = `${FileSortField}:${'asc' | 'desc'}`;

const SORT_OPTIONS: { value: SortValue; labelKey: TranslationKey }[] = [
  { value: 'createdAt:desc', labelKey: 'media.filters.sort.newest' },
  { value: 'createdAt:asc', labelKey: 'media.filters.sort.oldest' },
  { value: 'originalName:asc', labelKey: 'media.filters.sort.nameAsc' },
  { value: 'originalName:desc', labelKey: 'media.filters.sort.nameDesc' },
  { value: 'size:desc', labelKey: 'media.filters.sort.largest' },
  { value: 'size:asc', labelKey: 'media.filters.sort.smallest' },
];

interface FilterState {
  category: MediaCategory | 'all';
  minMB: string;
  maxMB: string;
  createdAfter: string;
  createdBefore: string;
  sort: SortValue;
}

const DEFAULT_FILTERS: FilterState = {
  category: 'all',
  minMB: '',
  maxMB: '',
  createdAfter: '',
  createdBefore: '',
  sort: 'createdAt:desc',
};

function mbToBytes(mb: string): number | undefined {
  const n = parseFloat(mb);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 1024 * 1024) : undefined;
}

/**
 * Human label for the kinds a slot accepts, e.g. "image" or "image / video".
 * Takes the translator as a parameter — this runs outside any component body.
 */
function describeAccepted(types: FileKind[], t: Translate): string {
  return types.map((kind) => t(KIND_LABEL_KEYS[kind]).toLowerCase()).join(' / ');
}

// Module-level so its identity is stable across renders — defining it inside the
// component would remount every <img> on each selection (visible as a flicker).
function FileThumb({ file }: { file: ApiFile }) {
  const { t } = useTranslation();
  const kind = kindFromMime(file.mimeType);
  const Icon = typeIcons[kind];
  // `null` for an authorized-access file — there is no URL to preview, so these
  // fall through to the type icon below.
  const url = resolveFileUrl(file);

  // A file the vendor's plan is hiding. It still picks and attaches perfectly
  // well — only the preview is gone — so this marks it rather than removing it.
  if (fileDisplayState(file) === 'blocked') {
    return (
      <div
        className="flex h-full w-full items-center justify-center bg-amber-500/10 text-amber-600"
        title={t('media.blocked.thumbnailHint')}
      >
        <Lock className="h-5 w-5" />
      </div>
    );
  }
  if (kind === 'image' && url) {
    return (
      <img
        src={url}
        alt={file.originalName ?? 'File'}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover"
        draggable={false}
      />
    );
  }
  if (kind === 'video' && url) {
    return (
      <div className="relative h-full w-full bg-black">
        <video
          src={url}
          muted
          preload="metadata"
          playsInline
          className="h-full w-full object-cover"
        />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="rounded-full bg-black/55 p-1.5 text-white">
            <Play className="h-4 w-4" />
          </span>
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-full w-full items-center justify-center">
      <div className={cn('rounded-lg p-3', typeColors[kind])}>
        <Icon className="h-8 w-8" />
      </div>
    </div>
  );
}

// Always-visible checkbox so users can tell at a glance what's selectable and
// what's already selected (and, in single-select, that they must unselect first).
//
// ⚠ No `backdrop-blur` here (or on anything else repeated per tile). Every
// blurred element is its own GPU layer; two dozen of them inside a sheet that
// is sliding in starved the Android WebView — photos drew half-way, the rest of
// the sheet stayed white, and only these boxes showed, as grey dots.
function SelectionBox({ checked }: { checked: boolean }) {
  return (
    <span
      className={cn(
        'flex h-5 w-5 items-center justify-center rounded-md border-2 transition-colors',
        checked
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-white/90 bg-black/40 text-transparent',
      )}
    >
      <Check className="h-3.5 w-3.5" />
    </span>
  );
}

export function MediaPicker({
  open,
  onClose,
  onSelect,
  multiple = false,
  acceptedTypes = ALL_KINDS,
  maxFiles,
  alreadySelectedIds = [],
}: MediaPickerProps) {
  const { t } = useTranslation();
  const fmt = useFormatters();
  const apiError = useApiError();
  const isMobile = useIsMobile();

  // Owner decision O-25: a team member without an editor key may upload but
  // not browse the library. Then the picker is an upload button and nothing
  // else, and what they upload is attached straight away — a ticket photo, a
  // product picture, a logo all keep working. `libraryForbidden` catches the
  // server saying so before the team context did (roles changed meanwhile).
  const { canUseFileLibrary } = useTeamContext();
  const [libraryForbidden, setLibraryForbidden] = useState(false);
  const libraryOpen = canUseFileLibrary && !libraryForbidden;

  const alreadySelected = useMemo(
    () => new Set(alreadySelectedIds),
    [alreadySelectedIds],
  );

  const [files, setFiles] = useState<ApiFile[]>([]);
  const [pagination, setPagination] = useState<FilePagination | null>(null);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(false);

  // Selection survives paging by keying chosen files by id.
  const [selected, setSelected] = useState<Record<string, ApiFile>>({});
  // Inline error when the user tries to pick a file outside the accepted kinds.
  const [selectError, setSelectError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Native only — nothing on the web ever opens it (CAPACITOR-PLAN.md → P4.3).
  const [sourceOpen, setSourceOpen] = useState(false);

  // ─── Query assembly ──────────────────────────────────────────────────────────

  const [sortBy, sortOrder] = filters.sort.split(':') as [FileSortField, 'asc' | 'desc'];
  const effectiveCategory: MediaCategory | undefined =
    filters.category === 'all' ? undefined : filters.category;

  const query: FileListParams = useMemo(
    () => ({
      page,
      limit: PICKER_LIMIT,
      search: search || undefined,
      category: effectiveCategory,
      minSize: mbToBytes(filters.minMB),
      maxSize: mbToBytes(filters.maxMB),
      createdAfter: filters.createdAfter || undefined,
      createdBefore: filters.createdBefore || undefined,
      sortBy,
      sortOrder,
    }),
    [page, search, effectiveCategory, filters, sortBy, sortOrder],
  );

  // The newest request wins: a slow earlier reply must not land on top of it.
  const requestSeq = useRef(0);
  const fetchFiles = useCallback(async () => {
    if (!libraryOpen) return;
    const seq = ++requestSeq.current;
    setIsLoading(true);
    try {
      const res = await listFiles(query);
      if (seq !== requestSeq.current) return;
      setFiles(res.files);
      setPagination(res.pagination);
    } catch (err) {
      if (seq !== requestSeq.current) return;
      // Not an error to show: the picker turns into its upload-only form.
      if (isFileLibraryForbidden(err)) setLibraryForbidden(true);
      else apiError.toast(err, { fallbackKey: 'media.errors.loadFailed' });
    } finally {
      if (seq === requestSeq.current) setIsLoading(false);
    }
  }, [query, apiError, libraryOpen]);

  // Reset everything when the picker opens. The type filter is *seeded* from the
  // accepted kinds (a single accepted kind pre-selects it) but stays changeable so
  // the user can browse other types — selecting an out-of-type file is rejected.
  const resetPendingRef = useRef(false);
  useEffect(() => {
    if (open) {
      setSelected({});
      setSelectError(null);
      setSearchInput('');
      setSearch('');
      setFilters({
        ...DEFAULT_FILTERS,
        category: acceptedTypes.length === 1 ? acceptedTypes[0] : 'all',
      });
      setPage(1);
      // Last opening's files must not show under this opening's filters.
      setFiles([]);
      setPagination(null);
      setIsLoading(libraryOpen);
      resetPendingRef.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Debounce the search box into the applied `search`.
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Any query change other than the page itself resets to page 1.
  useEffect(() => {
    setPage(1);
  }, [search, effectiveCategory, filters.minMB, filters.maxMB, filters.createdAfter, filters.createdBefore, filters.sort]);

  useEffect(() => {
    if (!open) return;
    // The reset above always re-renders with a new `filters` object, which runs
    // this again with the right query. Fetching now would load the previous
    // opening's query first — two loads, and the grid redrawn twice while the
    // sheet is still sliding in.
    if (resetPendingRef.current) {
      resetPendingRef.current = false;
      return;
    }
    fetchFiles();
  }, [open, fetchFiles]);

  // ─── Upload (button + drag-and-drop) ──────────────────────────────────────────

  const handleUpload = useCallback(
    async (picked: FileList | File[]) => {
      const arr = Array.from(picked);
      if (arr.length === 0) return;
      const invalid = validateMediaSelection(arr);
      if (invalid) {
        toast.error(invalid);
        return;
      }
      setUploading(true);
      setUploadPercent(0);
      try {
        const uploaded = await uploadMediaWithProgress(arr, setUploadPercent);
        if (!libraryOpen) {
          // No library to pick from afterwards, so the upload IS the choice.
          // Only the kinds this slot takes, and no more than it holds.
          const fitting = uploaded.filter((file) => acceptedTypes.includes(kindFromMime(file.mimeType)));
          const limit = multiple ? (maxFiles ?? fitting.length) : 1;
          const chosen = fitting.slice(0, limit);
          if (chosen.length === 0) {
            toast.error(t('media.picker.uploadOnlyWrongKind', { allowed: describeAccepted(acceptedTypes, t) }));
            return;
          }
          onSelect(chosen);
          onClose();
          return;
        }
        toast.success(t('media.library.uploaded', { count: arr.length }));
        if (page !== 1) setPage(1);
        else await fetchFiles();
      } catch (err) {
        toast.error(getUploadErrorMessage(err, arr));
      } finally {
        setUploading(false);
        setUploadPercent(0);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    },
    [page, fetchFiles, t, libraryOpen, acceptedTypes, multiple, maxFiles, onSelect, onClose],
  );

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (uploading) return;
    if (e.dataTransfer.files?.length) handleUpload(e.dataTransfer.files);
  };

  // On a device the Upload button opens the source sheet (camera / library /
  // files) instead of going straight to the system file chooser; on the web it
  // is the same click on the same hidden input it always was (P4.3).
  const requestUpload = () => {
    if (nativeMediaAvailable) setSourceOpen(true);
    else fileInputRef.current?.click();
  };

  // ─── Selection ─────────────────────────────────────────────────────────────

  const selectedIds = Object.keys(selected);
  const selectedCount = selectedIds.length;

  const toggleSelection = (file: ApiFile) => {
    if (alreadySelected.has(file.id)) return; // already attached to the target
    const kind = kindFromMime(file.mimeType);
    // Reject files outside the accepted kinds (the type filter is browsable, so a
    // user can land on, e.g., a PDF while picking a cover image).
    if (!selected[file.id] && !acceptedTypes.includes(kind)) {
      setSelectError(
        t('media.picker.kindNotAllowed', {
          kind: t(KIND_LABEL_KEYS[kind]),
          allowed: describeAccepted(acceptedTypes, t),
        }),
      );
      return;
    }
    setSelectError(null);
    setSelected((prev) => {
      if (prev[file.id]) {
        const next = { ...prev };
        delete next[file.id];
        return next;
      }
      if (!multiple) return { [file.id]: file };
      if (maxFiles && Object.keys(prev).length >= maxFiles) return prev;
      return { ...prev, [file.id]: file };
    });
  };

  const handleConfirm = () => {
    onSelect(Object.values(selected));
    onClose();
  };

  // The type filter is browsable, so the list shows whatever the current query
  // returns. Out-of-type files are blocked at selection time, not hidden here.
  const visibleFiles = files;

  // Search has its own box, so it isn't counted on the filter button's badge.
  const activeFilterCount =
    (filters.category !== 'all' ? 1 : 0) +
    (filters.minMB || filters.maxMB ? 1 : 0) +
    (filters.createdAfter || filters.createdBefore ? 1 : 0) +
    (filters.sort !== DEFAULT_FILTERS.sort ? 1 : 0);

  const hasActiveFilters = !!search || activeFilterCount > 0;

  // ─── Pieces ──────────────────────────────────────────────────────────────────

  // With the library, uploads land in it and the vendor picks from there, so
  // any number up to the per-upload ceiling. Without it the upload is the
  // choice, so a one-file slot asks for one file — nothing uploads unused.
  const uploadMany = libraryOpen || multiple;
  const uploadLimit = libraryOpen
    ? MAX_FILES_PER_UPLOAD
    : multiple
      ? Math.min(maxFiles ?? MAX_FILES_PER_UPLOAD, MAX_FILES_PER_UPLOAD)
      : 1;

  const uploadInputs = (
    <>
      <input
        ref={fileInputRef}
        type="file"
        multiple={uploadMany}
        // Points the phone at its gallery when only images are taken.
        accept={acceptForKinds(acceptedTypes)}
        className="hidden"
        onChange={(e) => e.target.files && handleUpload(e.target.files)}
      />
      <UploadSourceSheet
        open={sourceOpen}
        onOpenChange={setSourceOpen}
        onPicked={handleUpload}
        onBrowseFiles={() => fileInputRef.current?.click()}
        multiple={uploadMany}
        // The same ceiling `validateMediaSelection` enforces, applied at the
        // point of selection so the vendor is stopped by the picker rather than
        // by an error after choosing twelve photos.
        limit={uploadLimit}
        allowVideo
      />
    </>
  );

  const toolbar = (
    <div className="border-b px-4 py-3 sm:px-6">
      {uploadInputs}
      <SearchFilterBar
        value={searchInput}
        onChange={setSearchInput}
        placeholder={t('media.picker.searchPlaceholder')}
        activeFilterCount={activeFilterCount}
        onOpenFilters={() => setFiltersOpen(true)}
        filterLabel={t('media.picker.filterTitle')}
        trailing={
          <>
            <Button
              variant="outline"
              onClick={requestUpload}
              disabled={uploading}
              aria-label={t('common.actions.upload')}
              className="h-11 shrink-0 gap-2 rounded-xl max-sm:w-11 max-sm:px-0"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              <span className="hidden sm:inline">{t('common.actions.upload')}</span>
            </Button>
            {/* Grid only on a phone: at that width a fourth control squeezes the
                search box, and a list of truncated file names is no easier to
                pick from than the pictures themselves. */}
            <Tabs
              value={viewMode}
              onValueChange={(v) => setViewMode(v as 'grid' | 'list')}
              className="max-sm:hidden"
            >
              <TabsList className="h-11 rounded-xl">
                <TabsTrigger value="grid" className="px-2" aria-label={t('media.picker.gridView')}>
                  <Grid3X3 className="h-4 w-4" />
                </TabsTrigger>
                <TabsTrigger value="list" className="px-2" aria-label={t('media.picker.listView')}>
                  <List className="h-4 w-4" />
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </>
        }
      />
    </div>
  );

  const grid = (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-4 lg:grid-cols-5">
      {visibleFiles.map((file) => {
        const added = alreadySelected.has(file.id);
        const isSelected = added || !!selected[file.id];
        return (
          <div
            key={file.id}
            onClick={() => toggleSelection(file)}
            className={cn(
              'group relative overflow-hidden rounded-lg border-2 transition-colors',
              added
                ? 'cursor-default border-primary/40 opacity-70'
                : isSelected
                  ? 'cursor-pointer border-primary bg-primary/5'
                  : 'cursor-pointer border-transparent hover:border-muted',
            )}
          >
            <div className="relative aspect-square overflow-hidden rounded-md bg-muted sm:rounded-b-none">
              <FileThumb file={file} />
              <div className="absolute right-1.5 top-1.5 sm:right-2 sm:top-2">
                <SelectionBox checked={isSelected} />
              </div>
              {added && (
                <div className="absolute bottom-1.5 left-1.5 sm:bottom-2 sm:left-2">
                  <Badge className="bg-primary text-xs text-primary-foreground">{t('media.picker.added')}</Badge>
                </div>
              )}
            </div>
            {/* The file name only where a tile is wide enough to show some of
                it; on a phone it truncated to a few letters under every picture. */}
            <div className="hidden px-3 py-2.5 sm:block">
              <p className="truncate text-sm font-medium">{file.originalName ?? t('media.details.untitled')}</p>
            </div>
          </div>
        );
      })}
    </div>
  );

  const listView = (
    <div className="space-y-2">
      {visibleFiles.map((file) => {
        const added = alreadySelected.has(file.id);
        const isSelected = added || !!selected[file.id];
        return (
          <div
            key={file.id}
            onClick={() => toggleSelection(file)}
            className={cn(
              'flex items-center gap-4 rounded-lg border p-3 transition-all',
              added
                ? 'cursor-default border-primary/40 opacity-70'
                : isSelected
                  ? 'cursor-pointer border-primary bg-primary/5'
                  : 'cursor-pointer border-transparent hover:border-muted hover:bg-muted/50',
            )}
          >
            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-md border bg-muted">
              <FileThumb file={file} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{file.originalName ?? t('media.details.untitled')}</p>
              <p className="text-xs text-muted-foreground">
                {fmt.fileSize(file.size)} · {fmt.date(file.createdAt)}
              </p>
            </div>
            {added && (
              <Badge className="bg-primary text-xs text-primary-foreground">{t('media.picker.added')}</Badge>
            )}
            <SelectionBox checked={isSelected} />
          </div>
        );
      })}
    </div>
  );

  const content = (
    <div
      className="relative flex flex-1 flex-col overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        if (!uploading) setDragActive(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragActive(false);
      }}
      onDrop={onDrop}
    >
      {uploading && (
        <div className="border-b bg-muted/30 px-4 py-3 sm:px-6">
          <div className="mb-1 flex justify-between text-xs">
            <span className="text-muted-foreground">{t('media.picker.uploading')}</span>
            <span>{uploadPercent}%</span>
          </div>
          <Progress value={uploadPercent} className="h-1.5" />
        </div>
      )}

      {libraryOpen ? toolbar : uploadInputs}

      {!libraryOpen && (
        // Upload-only (O-25): no list to browse, one plain way in. The same
        // drag-and-drop works on this whole area on a desktop.
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-12 text-center">
          <Button onClick={requestUpload} disabled={uploading} className="h-11 gap-2 px-6">
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
            {t('common.actions.upload')}
          </Button>
          <p className="max-w-xs text-sm text-muted-foreground">{t('media.picker.uploadOnlyHint')}</p>
        </div>
      )}

      {/* Out-of-type selection error — inline, contextual, auto-clears on a valid pick */}
      {selectError && (
        <div className="flex items-start gap-2 border-b border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive sm:px-6">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{selectError}</span>
          <button
            type="button"
            onClick={() => setSelectError(null)}
            className="shrink-0 rounded-sm p-0.5 hover:bg-destructive/15"
            aria-label={t('common.actions.close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Content */}
      {libraryOpen && (
      <div
        className={cn(
          'flex-1 overflow-auto overscroll-contain p-4 transition-opacity sm:p-6',
          // A reload (filter, page, upload) keeps the photos on screen, dimmed,
          // instead of swapping them for placeholders and decoding them again.
          isLoading && visibleFiles.length > 0 && 'opacity-60',
        )}
        aria-busy={isLoading}
      >
        {isLoading && visibleFiles.length === 0 ? (
          viewMode === 'grid' ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-4 lg:grid-cols-5">
              {Array.from({ length: 10 }).map((_, i) => (
                <Skeleton key={i} className="aspect-square" />
              ))}
            </div>
          ) : (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-14" />
              ))}
            </div>
          )
        ) : visibleFiles.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm text-muted-foreground">{t('media.picker.noFiles')}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {/* The same Upload the toolbar offers, where the eye already is —
                  an empty library is the common case the first time a vendor
                  adds product photos. */}
              <Button
                variant="outline"
                size="sm"
                onClick={requestUpload}
                disabled={uploading}
                className="gap-2"
              >
                <Upload className="h-4 w-4" />
                {t('common.actions.upload')}
              </Button>
              {hasActiveFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchInput('');
                    setFilters(DEFAULT_FILTERS);
                  }}
                >
                  {t('media.picker.clearFilters')}
                </Button>
              )}
            </div>
          </div>
        ) : viewMode === 'grid' ? (
          grid
        ) : (
          listView
        )}

        {/* Pagination */}
        {pagination && pagination.pages > 1 && (
          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="min-w-0 text-sm text-muted-foreground">
              {t('common.pagination.pageOf', { page: pagination.page, total: pagination.pages })}
              <span className="hidden sm:inline">
                {' · '}
                {t('media.picker.totalFiles', { count: pagination.total })}
              </span>
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1 || isLoading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="gap-1"
              >
                <ChevronLeft className="h-4 w-4" />
                {t('common.pagination.previous')}
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pagination.pages || isLoading}
                onClick={() => setPage((p) => p + 1)}
                className="gap-1"
              >
                {t('common.pagination.next')}
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
      )}

      {/* Drag overlay */}
      {dragActive && (
        <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-primary/10 backdrop-blur-sm">
          <div className="rounded-2xl border-2 border-dashed border-primary bg-background px-10 py-8 text-center shadow-lg">
            <Upload className="mx-auto mb-3 h-10 w-10 text-primary" />
            <p className="text-lg font-semibold">{t('media.picker.dropToUpload')}</p>
            <p className="text-sm text-muted-foreground">
              {t('media.upload.limits', { maxFiles: MAX_FILES_PER_UPLOAD })}
            </p>
          </div>
        </div>
      )}
    </div>
  );

  // On a phone: a quiet Cancel and a thumb-sized primary that takes the rest of
  // the row. On desktop: the two buttons at either end, as before.
  const footer = (
    <div className="flex items-center justify-between gap-3 border-t px-4 py-3 sm:px-6 sm:py-4">
      <Button variant={isMobile ? 'ghost' : 'outline'} onClick={onClose} className="max-md:h-11">
        {t('common.actions.cancel')}
      </Button>
      {/* Upload-only attaches on upload; there is nothing to confirm. */}
      {libraryOpen && (
        <Button onClick={handleConfirm} disabled={selectedCount === 0} className="max-md:h-11 max-md:flex-1">
          {selectedCount > 0
            ? t('media.picker.selectCount', { count: selectedCount })
            : t('common.actions.select')}
        </Button>
      )}
    </div>
  );

  const titleNode = (
    <div className="flex items-center justify-between">
      <span>{t(libraryOpen ? 'media.picker.selectMedia' : 'media.picker.uploadOnlyTitle')}</span>
      {multiple && libraryOpen && (
        <span className="text-sm font-normal text-muted-foreground">
          {maxFiles
            ? t('media.picker.selectedOfMax', { count: selectedCount, max: maxFiles })
            : t('media.picker.selected', { count: selectedCount })}
        </span>
      )}
    </div>
  );

  const filterSheet = (
    <FilterSheet
      open={filtersOpen}
      onOpenChange={setFiltersOpen}
      title={t('media.picker.filterTitle')}
      activeCount={activeFilterCount}
      onClear={() => setFilters(DEFAULT_FILTERS)}
      applyLabel={t('media.filters.apply')}
    >
      <MediaPickerFilters filters={filters} onChange={setFilters} />
    </FilterSheet>
  );

  return (
    <>
      {isMobile ? (
        <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
          <SheetContent
            side="bottom"
            className={cn(
              'flex flex-col gap-0 rounded-t-2xl p-0 pb-[env(safe-area-inset-bottom)] [&>button]:hidden',
              libraryOpen ? 'h-[92dvh]' : 'max-h-[92dvh]',
            )}
          >
            <SheetHeader className="border-b px-4 pb-3 pt-4 text-left">
              <SheetTitle>{titleNode}</SheetTitle>
            </SheetHeader>
            {content}
            {footer}
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
          <DialogContent
            className={cn(
              'flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0',
              libraryOpen ? 'max-w-5xl' : 'max-w-md',
            )}
          >
            <DialogHeader className="border-b px-6 pb-4 pt-6">
              <DialogTitle>{titleNode}</DialogTitle>
            </DialogHeader>
            {content}
            {footer}
          </DialogContent>
        </Dialog>
      )}

      {filterSheet}
    </>
  );
}

// ─── Filter panel ───────────────────────────────────────────────────────────────

function MediaPickerFilters({
  filters,
  onChange,
}: {
  filters: FilterState;
  onChange: (f: FilterState) => void;
}) {
  const { t } = useTranslation();
  const set = <K extends keyof FilterState>(key: K, value: FilterState[K]) =>
    onChange({ ...filters, [key]: value });

  return (
    <>
      <FilterSection title={t('media.picker.fileType')}>
        <FilterChips
          options={ALL_KINDS.map((k) => ({ value: k, labelKey: KIND_LABEL_KEYS[k] }))}
          value={filters.category === 'all' ? undefined : (filters.category as FileKind)}
          onChange={(v) => set('category', (v ?? 'all') as MediaCategory | 'all')}
          allLabel={t('media.filters.allTypes')}
        />
      </FilterSection>

      <FilterSection title={t('media.picker.sizeMb')}>
        <div className="flex items-center gap-2">
          <FilterField label={t('media.picker.sizeMin')} htmlFor="picker-min-mb" className="flex-1">
            <Input
              id="picker-min-mb"
              type="number"
              min={0}
              placeholder="0"
              value={filters.minMB}
              onChange={(e) => set('minMB', e.target.value)}
              className="h-11 rounded-xl"
            />
          </FilterField>
          <FilterField label={t('media.picker.sizeMax')} htmlFor="picker-max-mb" className="flex-1">
            <Input
              id="picker-max-mb"
              type="number"
              min={0}
              placeholder={t('media.picker.sizeAny')}
              value={filters.maxMB}
              onChange={(e) => set('maxMB', e.target.value)}
              className="h-11 rounded-xl"
            />
          </FilterField>
        </div>
      </FilterSection>

      <FilterSection title={t('media.picker.uploadedOn')}>
        <div className="grid grid-cols-2 gap-2">
          <FilterField label={t('media.picker.uploadedAfter')} htmlFor="picker-after">
            <Input
              id="picker-after"
              type="date"
              value={filters.createdAfter}
              onChange={(e) => set('createdAfter', e.target.value)}
              className="h-11 rounded-xl"
            />
          </FilterField>
          <FilterField label={t('media.picker.uploadedBefore')} htmlFor="picker-before">
            <Input
              id="picker-before"
              type="date"
              value={filters.createdBefore}
              onChange={(e) => set('createdBefore', e.target.value)}
              className="h-11 rounded-xl"
            />
          </FilterField>
        </div>
      </FilterSection>

      <FilterSection title={t('media.picker.sortBy')}>
        <FilterChips
          options={SORT_OPTIONS}
          value={filters.sort}
          onChange={(v) => set('sort', (v ?? DEFAULT_FILTERS.sort) as SortValue)}
          hideAll
        />
      </FilterSection>
    </>
  );
}
