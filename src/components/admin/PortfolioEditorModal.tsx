import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import {
  PortfolioProject,
  ProjectType,
  ProjectClassification,
  CaseStudyContent,
  CaseStudyMediaItem,
} from '../../types';
import {
  uploadPortfolioMedia,
  PORTFOLIO_CLASSIFICATIONS,
  getClassificationInfo,
  resolveProjectClassification,
} from '../../lib/portfolio';
import {
  X,
  UploadCloud,
  Layers,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  Loader2,
  Trash2,
  ArrowUp,
  ArrowDown,
  Plus,
  Link2,
  Image as ImageIcon,
  Star,
  Check,
} from 'lucide-react';

export const PORTFOLIO_CATEGORIES: readonly PortfolioProject['category'][] = [
  'Branding',
  'Logo',
  'Poster',
  'Illustration',
  'Social Media',
  'Book Covers',
  'Other',
];

const PREFERRED_STUDIO_SOFTWARE: readonly string[] = [
  'Illustrator',
  'Photoshop',
  'Lightroom',
  'Figma',
  'Affinity',
];

const isSameToolName = (entry: string, preferred: string): boolean => {
  const a = entry.trim().toLowerCase();
  const b = preferred.trim().toLowerCase();
  return a === b || a === `adobe ${b}`;
};

const isPortfolioCategory = (val: unknown): val is PortfolioProject['category'] =>
  typeof val === 'string' && (PORTFOLIO_CATEGORIES as readonly string[]).includes(val);

const DEFAULT_PROJECT_IMAGE =
  'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=900&auto=format&fit=crop&q=80';

const isValidHttpUrl = (raw: string): boolean => {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

const isDisallowedSvgFile = (file: File): boolean =>
  file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);

const isSupportedRasterImage = (file: File): boolean =>
  file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(file.name);

const makeSlideId = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? `slide-${crypto.randomUUID().slice(0, 8)}`
    : `slide-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

interface PortfolioEditorModalProps {
  isOpen: boolean;
  project: PortfolioProject | null;
  defaultCategory?: PortfolioProject['category'];
  defaultProjectType?: ProjectType;
  defaultClassification?: ProjectClassification;
  onClose: () => void;
  onSaved?: (saved: PortfolioProject) => void;
}

export const PortfolioEditorModal: React.FC<PortfolioEditorModalProps> = ({
  isOpen,
  project,
  defaultCategory = 'Branding',
  defaultProjectType = 'concept',
  defaultClassification,
  onClose,
  onSaved,
}) => {
  const {
    currentUser,
    services = [],
    addPortfolioProject,
    updatePortfolioProject,
  } = useApp();

  const isAdmin = currentUser?.role === 'admin';
  const resolvedDefaultClassification: ProjectClassification =
    defaultClassification || (defaultProjectType === 'client' ? 'client' : 'personal');

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<PortfolioProject['category']>(
    isPortfolioCategory(defaultCategory) ? defaultCategory : 'Branding'
  );
  const [client, setClient] = useState('');
  const [date, setDate] = useState(new Date().getFullYear().toString());
  const [shortDesc, setShortDesc] = useState('');
  const [artworkUrlInput, setArtworkUrlInput] = useState('');
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);
  const [isGalleryDragActive, setIsGalleryDragActive] = useState(false);
  const [featured, setFeatured] = useState(false);
  const [classification, setClassification] = useState<ProjectClassification>(
    resolvedDefaultClassification
  );
  const [serviceId, setServiceId] = useState<string | undefined>(undefined);
  const [toolsInput, setToolsInput] = useState('');
  const [tagsInput, setTagsInput] = useState('');

  // Visual Case Study Presentation state
  const [presentationSlides, setPresentationSlides] = useState<CaseStudyMediaItem[]>([]);
  const [presentationLayout, setPresentationLayout] = useState<'seamless' | 'spaced'>('seamless');
  const [presentationLink, setPresentationLink] = useState('');
  const [slideUrlInput, setSlideUrlInput] = useState('');
  const [isPresentationExpanded, setIsPresentationExpanded] = useState(true);
  const [isDragActive, setIsDragActive] = useState(false);
  const [slideUploadProgress, setSlideUploadProgress] = useState<string | null>(null);

  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (project) {
      setTitle(project.title || '');
      const validCat: PortfolioProject['category'] = isPortfolioCategory(project.category)
        ? project.category
        : 'Other';
      setCategory(validCat);
      setClient(project.client || '');
      setDate(project.date || new Date().getFullYear().toString());
      setShortDesc(project.shortDesc || '');
      const initialGallery = Array.from(
        new Set(
          [project.image, ...(project.gallery || [])]
            .map((u) => (typeof u === 'string' ? u.trim() : ''))
            .filter(Boolean)
        )
      );
      setArtworkUrlInput('');
      setGalleryImages(initialGallery);
      setFeatured(Boolean(project.featured));
      setClassification(resolveProjectClassification(project));
      setServiceId(project.serviceId);
      setToolsInput((project.tools || []).join(', '));
      setTagsInput((project.tags || []).join(', '));

      const existingSlides = Array.isArray(project.caseStudy?.media?.presentation)
        ? project.caseStudy!.media!.presentation.map((item) => ({
            id: item.id || makeSlideId(),
            url: item.url,
            caption: item.caption || '',
            type: item.type || 'image',
          }))
        : [];
      setPresentationSlides(existingSlides);
      setPresentationLayout(
        project.caseStudy?.presentationLayout === 'spaced' ? 'spaced' : 'seamless'
      );
      setPresentationLink(project.caseStudy?.presentationLink || '');
      setSlideUrlInput('');
      setIsPresentationExpanded(true);
    } else {
      setTitle('');
      setCategory(isPortfolioCategory(defaultCategory) ? defaultCategory : 'Branding');
      setClient('');
      setDate(new Date().getFullYear().toString());
      setShortDesc('');
      setArtworkUrlInput('');
      setGalleryImages([]);
      setFeatured(false);
      setClassification(resolvedDefaultClassification);
      setServiceId(undefined);
      setToolsInput('');
      setTagsInput('');
      setPresentationSlides([]);
      setPresentationLayout('seamless');
      setPresentationLink('');
      setSlideUrlInput('');
      setIsPresentationExpanded(true);
    }
    setUploadProgressText(null);
    setIsGalleryDragActive(false);
    setSlideUploadProgress(null);
    setIsDragActive(false);
    setError(null);
  }, [isOpen, project, defaultCategory, resolvedDefaultClassification]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving && !isUploadingMedia && !slideUploadProgress) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, isUploadingMedia, slideUploadProgress, onClose]);

  if (!isOpen || !isAdmin) return null;

  const uploadGalleryFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );
    if (incoming.length === 0) return;

    const validFiles: File[] = [];
    for (const file of incoming) {
      if (isDisallowedSvgFile(file)) {
        setError('SVG files are not supported. Please upload PNG, JPG, or WebP images.');
        return;
      }
      if (!isSupportedRasterImage(file)) {
        setError(`"${file.name}" is not a supported image file. Please upload PNG, JPG, or WebP images.`);
        return;
      }
      validFiles.push(file);
    }

    setIsUploadingMedia(true);
    setError(null);
    const uploadedUrls: string[] = [];
    try {
      for (let i = 0; i < validFiles.length; i++) {
        const file = validFiles[i];
        setUploadProgressText(
          validFiles.length > 1
            ? `Uploading ${i + 1} of ${validFiles.length}...`
            : 'Uploading...'
        );
        const result = await uploadPortfolioMedia(file, file.name || `artwork-${i + 1}.jpg`);
        if (result.error || !result.publicUrl) {
          setError(result.error || `Failed to upload "${file.name}".`);
          break;
        }
        uploadedUrls.push(result.publicUrl);
      }

      if (uploadedUrls.length > 0) {
        setGalleryImages((prev) => Array.from(new Set([...prev, ...uploadedUrls])));
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to upload portfolio media.');
    } finally {
      setIsUploadingMedia(false);
      setUploadProgressText(null);
    }
  };

  const handleCoverMediaUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await uploadGalleryFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleDropGalleryFiles = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsGalleryDragActive(false);
    if (isUploadingMedia) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await uploadGalleryFiles(e.dataTransfer.files);
    }
  };

  const handleAddGalleryUrl = () => {
    const trimmed = artworkUrlInput.trim();
    if (!trimmed) return;
    if (!isValidHttpUrl(trimmed)) {
      setError('Please enter a valid http:// or https:// image URL.');
      return;
    }
    setError(null);
    setGalleryImages((prev) => Array.from(new Set([...prev, trimmed])));
    setArtworkUrlInput('');
  };

  const handleSetPrimaryCover = (idx: number) => {
    if (idx <= 0 || idx >= galleryImages.length) return;
    const targetUrl = galleryImages[idx];
    const reordered = [
      targetUrl,
      ...galleryImages.filter((_, i) => i !== idx),
    ];
    setGalleryImages(reordered);
  };

  const handleMoveGalleryImage = (idx: number, direction: -1 | 1) => {
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= galleryImages.length) return;
    const next = [...galleryImages];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setGalleryImages(next);
  };

  const handleRemoveGalleryImage = (idx: number) => {
    setGalleryImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const parsedToolsList = toolsInput
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  const handleTogglePreferredTool = (software: string) => {
    const isSelected = parsedToolsList.some((item) => isSameToolName(item, software));
    const nextTools = isSelected
      ? parsedToolsList.filter((item) => !isSameToolName(item, software))
      : [...parsedToolsList, software];
    setToolsInput(nextTools.join(', '));
  };

  const uploadPresentationFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
    );
    if (incoming.length === 0) return;

    const validFiles: File[] = [];
    for (const file of incoming) {
      if (isDisallowedSvgFile(file)) {
        setError('SVG files are not supported. Export your presentation boards as PNG, JPG, or WebP.');
        return;
      }
      if (!isSupportedRasterImage(file)) {
        setError(`"${file.name}" is not a supported image file. Export slides as PNG, JPG, or WebP.`);
        return;
      }
      validFiles.push(file);
    }

    setError(null);
    const uploaded: CaseStudyMediaItem[] = [];
    try {
      for (let i = 0; i < validFiles.length; i++) {
        const file = validFiles[i];
        setSlideUploadProgress(
          validFiles.length > 1
            ? `Uploading board ${i + 1} of ${validFiles.length}...`
            : 'Uploading presentation board...'
        );
        const result = await uploadPortfolioMedia(file, file.name || `slide-${i + 1}.png`);
        if (result.error || !result.publicUrl) {
          setError(result.error || `Failed to upload "${file.name}".`);
          break;
        }
        uploaded.push({
          id: makeSlideId(),
          url: result.publicUrl,
          caption: '',
          type: 'image',
        });
      }

      if (uploaded.length > 0) {
        setPresentationSlides((prev) => [...prev, ...uploaded]);
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to upload presentation boards.');
    } finally {
      setSlideUploadProgress(null);
    }
  };

  const handlePresentationFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await uploadPresentationFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleDropSlides = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    if (slideUploadProgress) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await uploadPresentationFiles(e.dataTransfer.files);
    }
  };

  const handleAddSlideByUrl = () => {
    const trimmed = slideUrlInput.trim();
    if (!trimmed) return;
    if (!isValidHttpUrl(trimmed)) {
      setError('Please enter a valid http:// or https:// image URL for the presentation board.');
      return;
    }
    setError(null);
    const nextSlide: CaseStudyMediaItem = {
      id: makeSlideId(),
      url: trimmed,
      caption: '',
      type: 'image',
    };
    setPresentationSlides((prev) => [...prev, nextSlide]);
    setSlideUrlInput('');
  };

  const handleMoveSlide = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= presentationSlides.length) return;
    setPresentationSlides((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return next;
    });
  };

  const handleSlideCaptionChange = (id: string | undefined, index: number, caption: string) => {
    setPresentationSlides((prev) =>
      prev.map((slide, idx) =>
        (id ? slide.id === id : idx === index) ? { ...slide, caption } : slide
      )
    );
  };

  const handleRemoveSlide = (index: number) => {
    setPresentationSlides((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setError(null);

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Project title is required.');
      return;
    }

    const cleanPresentationLink = presentationLink.trim();
    if (cleanPresentationLink && !isValidHttpUrl(cleanPresentationLink)) {
      setError('Presentation link must be a valid http:// or https:// URL.');
      return;
    }

    const parsedTools = toolsInput
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    const parsedTags = tagsInput
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    const resolvedTags = parsedTags.length > 0 ? parsedTags : [category];

    const cleanedSlides: CaseStudyMediaItem[] = presentationSlides
      .filter((s) => typeof s.url === 'string' && s.url.trim().length > 0)
      .map((s) => ({
        id: s.id || makeSlideId(),
        url: s.url.trim(),
        caption: s.caption?.trim() || undefined,
        type: 'image',
      }));

    const pendingUrl = artworkUrlInput.trim();
    if (pendingUrl && !isValidHttpUrl(pendingUrl)) {
      setError('Artwork image URL must be a valid http:// or https:// URL.');
      return;
    }

    const cleanedGalleryUrls = Array.from(
      new Set(
        [...galleryImages, ...(pendingUrl ? [pendingUrl] : [])]
          .map((u) => (typeof u === 'string' ? u.trim() : ''))
          .filter(Boolean)
      )
    );

    const resolvedImg =
      cleanedGalleryUrls[0] ||
      (cleanedSlides.length > 0 ? cleanedSlides[0].url : DEFAULT_PROJECT_IMAGE);
    const finalGallery =
      cleanedGalleryUrls.length > 0 ? cleanedGalleryUrls : [resolvedImg];

    const existingCaseStudy = project?.caseStudy || {};
    const nextMedia = {
      ...(existingCaseStudy.media || {}),
      presentation: cleanedSlides,
    };

    const classificationInfo = getClassificationInfo(classification);
    const derivedProjectType: ProjectType = classificationInfo.dbProjectType;

    const nextCaseStudy: CaseStudyContent = {
      ...existingCaseStudy,
      media: nextMedia,
      presentationLayout,
      presentationLink: cleanPresentationLink || undefined,
      projectClassification: classification,
    };

    setIsSaving(true);
    try {
      if (project) {
        const updates: Partial<PortfolioProject> = {
          title: cleanTitle,
          category,
          client: client.trim(),
          date: date.trim() || new Date().getFullYear().toString(),
          shortDesc: shortDesc.trim(),
          fullDesc: shortDesc.trim() || project.fullDesc || '',
          image: resolvedImg,
          gallery: finalGallery,
          featured,
          projectType: derivedProjectType,
          projectClassification: classification,
          serviceId,
          tools: parsedTools,
          tags: resolvedTags,
          caseStudy: nextCaseStudy,
        };

        const res = await updatePortfolioProject(project.id, updates);
        if (res && !res.success) {
          throw new Error(res.error || 'Failed to update portfolio project.');
        }
        onSaved?.({ ...project, ...updates });
      } else {
        const newId =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? `proj-${crypto.randomUUID().slice(0, 8)}`
            : `proj-${Date.now()}`;

        const newProject: PortfolioProject = {
          id: newId,
          title: cleanTitle,
          category,
          client: client.trim(),
          date: date.trim() || new Date().getFullYear().toString(),
          shortDesc: shortDesc.trim(),
          fullDesc: shortDesc.trim(),
          image: resolvedImg,
          gallery: finalGallery,
          featured,
          projectType: derivedProjectType,
          projectClassification: classification,
          serviceId,
          tools: parsedTools,
          tags: resolvedTags,
          caseStudy: nextCaseStudy,
        };

        const res = await addPortfolioProject(newProject);
        if (res && !res.success) {
          throw new Error(res.error || 'Failed to save portfolio project.');
        }
        onSaved?.(newProject);
      }

      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to save portfolio project.');
    } finally {
      setIsSaving(false);
    }
  };

  const isBusy = isSaving || isUploadingMedia || Boolean(slideUploadProgress);

  return (
    <div
      onClick={() => !isBusy && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="portfolio-editor-modal-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-surface border border-hairline rounded-3xl max-w-2xl w-full p-6 sm:p-8 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto animate-in zoom-in-95 duration-150"
      >
        <div className="flex items-center justify-between pb-3 border-b border-hairline">
          <h3
            id="portfolio-editor-modal-title"
            className="font-display text-xl font-bold text-carbon"
          >
            {project ? 'Edit Portfolio Work' : 'Add Portfolio Work'}
          </h3>
          <button
            type="button"
            onClick={() => !isBusy && onClose()}
            aria-label="Close project editor"
            className="p-1.5 rounded-full text-graphite hover:text-carbon hover:bg-surface-secondary cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 text-xs rounded-xl border border-red-200 dark:border-red-900/50">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-mono uppercase text-graphite mb-1 font-semibold">
              Project Title
            </label>
            <input
              type="text"
              required
              value={title}
              placeholder="e.g. Solaris Brand System"
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-surface-secondary border border-hairline rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-carbon focus:outline-hidden focus:border-accent"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-mono uppercase text-graphite mb-1 font-semibold">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as PortfolioProject['category'])}
                className="w-full bg-surface-secondary border border-hairline rounded-xl px-3.5 py-2.5 text-xs text-carbon focus:outline-hidden focus:border-accent"
              >
                {PORTFOLIO_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-mono uppercase text-graphite mb-1 font-semibold">
                {getClassificationInfo(classification).originHeading}
              </label>
              <input
                type="text"
                value={client}
                placeholder={
                  classification === 'institutional'
                    ? 'e.g. CIT-U Marketing Office'
                    : classification === 'personal'
                      ? 'e.g. Personal Exploration'
                      : classification === 'academic'
                        ? 'e.g. Multimedia Design Course'
                        : 'e.g. Acme Studio'
                }
                onChange={(e) => setClient(e.target.value)}
                className="w-full bg-surface-secondary border border-hairline rounded-xl px-3.5 py-2.5 text-xs text-carbon focus:outline-hidden focus:border-accent"
              />
            </div>

            <div>
              <label className="block text-xs font-mono uppercase text-graphite mb-1 font-semibold">
                Year / Date
              </label>
              <input
                type="text"
                value={date}
                placeholder="e.g. 2026"
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-surface-secondary border border-hairline rounded-xl px-3.5 py-2.5 text-xs text-carbon focus:outline-hidden focus:border-accent"
              />
            </div>
          </div>

          {/* Classification, Associated Service, Featured */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-surface-secondary border border-hairline">
            <div>
              <label className="block text-[11px] font-mono uppercase text-graphite mb-1 font-semibold">
                Portfolio Category
              </label>
              <select
                value={classification}
                onChange={(e) => setClassification(e.target.value as ProjectClassification)}
                className="w-full bg-surface border border-hairline rounded-xl px-3 py-2 text-xs text-carbon focus:outline-hidden focus:border-accent"
              >
                {PORTFOLIO_CLASSIFICATIONS.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.title}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-graphite mt-1.5 leading-snug">
                {getClassificationInfo(classification).description}
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-mono uppercase text-graphite mb-1 font-semibold">
                Associated Studio Service
              </label>
              <select
                value={serviceId || ''}
                onChange={(e) => setServiceId(e.target.value || undefined)}
                className="w-full bg-surface border border-hairline rounded-xl px-3 py-2 text-xs text-carbon focus:outline-hidden focus:border-accent"
              >
                <option value="">-- No associated service --</option>
                {services.map((svc) => (
                  <option key={svc.id} value={svc.id}>
                    {svc.name} ({svc.category})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2 pt-1 flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-carbon">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className="rounded border-hairline text-accent focus:ring-accent w-4 h-4 cursor-pointer"
                />
                <span>Feature this project on the Home Page showcase</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-mono uppercase text-graphite mb-1 font-semibold">
              Short Description / Abstract
            </label>
            <textarea
              rows={2}
              value={shortDesc}
              placeholder="Concise editorial summary displayed on cards and previews..."
              onChange={(e) => setShortDesc(e.target.value)}
              className="w-full bg-surface-secondary border border-hairline rounded-xl p-3 text-xs text-carbon focus:outline-hidden focus:border-accent resize-none"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-mono uppercase text-graphite font-semibold">
                Cover Thumbnail &amp; Artwork Images
              </label>
              {galleryImages.length > 0 && (
                <span className="text-[11px] font-mono text-graphite">
                  {galleryImages.length} {galleryImages.length === 1 ? 'image' : 'images'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap gap-2">
              <input
                type="url"
                value={artworkUrlInput}
                placeholder="Paste image URL (https://...) to add"
                onChange={(e) => setArtworkUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddGalleryUrl();
                  }
                }}
                className="flex-1 min-w-[180px] bg-surface-secondary border border-hairline rounded-xl px-3.5 py-2.5 text-xs text-carbon focus:outline-hidden focus:border-accent"
              />
              {artworkUrlInput.trim() && (
                <button
                  type="button"
                  onClick={handleAddGalleryUrl}
                  className="shrink-0 px-3.5 py-2 rounded-full bg-surface-secondary border border-hairline hover:border-accent text-xs font-semibold text-carbon inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add URL</span>
                </button>
              )}
              <label className="shrink-0 px-4 py-2 rounded-full bg-surface-secondary border border-hairline text-xs font-mono text-carbon hover:border-accent cursor-pointer flex items-center gap-1.5 transition-colors">
                {isUploadingMedia ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <UploadCloud className="w-3.5 h-3.5" />
                )}
                <span>{uploadProgressText || 'Upload'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  multiple
                  onChange={handleCoverMediaUpload}
                  className="hidden"
                  disabled={isUploadingMedia}
                />
              </label>
            </div>

            {/* Multi-Image Dropzone & Thumbnail Gallery */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsGalleryDragActive(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsGalleryDragActive(false);
              }}
              onDrop={handleDropGalleryFiles}
              className={`rounded-2xl border border-dashed p-3 transition-colors ${
                isGalleryDragActive
                  ? 'border-accent bg-accent/5'
                  : 'border-hairline bg-surface-secondary/50'
              }`}
            >
              {galleryImages.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {galleryImages.map((imgUrl, idx) => (
                      <div
                        key={`${imgUrl}-${idx}`}
                        className={`group relative aspect-[4/3] rounded-xl overflow-hidden bg-surface border ${
                          idx === 0
                            ? 'border-[#D4FF38] ring-1 ring-[#D4FF38]/50'
                            : 'border-hairline'
                        }`}
                      >
                        <img
                          src={imgUrl}
                          alt={`Artwork ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />

                        {/* Cover Badge or Set Cover Action */}
                        <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                          {idx === 0 ? (
                            <span className="px-2 py-0.5 rounded-full bg-[#D4FF38] text-[#111114] text-[10px] font-bold uppercase tracking-wider shadow-xs">
                              Cover
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSetPrimaryCover(idx)}
                              title="Set as cover thumbnail"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/70 hover:bg-[#D4FF38] text-white hover:text-[#111114] text-[10px] font-semibold opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-all cursor-pointer"
                            >
                              <Star className="w-2.5 h-2.5" />
                              <span>Cover</span>
                            </button>
                          )}
                        </div>

                        {/* Remove Button */}
                        <button
                          type="button"
                          onClick={() => handleRemoveGalleryImage(idx)}
                          aria-label={`Remove image ${idx + 1}`}
                          title="Remove image"
                          className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 hover:bg-red-600 text-white flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-all cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>

                        {/* Reorder Arrows */}
                        {galleryImages.length > 1 && (
                          <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => handleMoveGalleryImage(idx, -1)}
                              disabled={idx === 0}
                              aria-label={`Move image ${idx + 1} left`}
                              className="w-6 h-6 rounded-full bg-black/70 hover:bg-black/90 text-white disabled:opacity-30 flex items-center justify-center cursor-pointer"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveGalleryImage(idx, 1)}
                              disabled={idx === galleryImages.length - 1}
                              aria-label={`Move image ${idx + 1} right`}
                              className="w-6 h-6 rounded-full bg-black/70 hover:bg-black/90 text-white disabled:opacity-30 flex items-center justify-center cursor-pointer"
                            >
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}

                    {/* Quick "+ Add More" Tile */}
                    <label className="aspect-[4/3] rounded-xl border border-dashed border-hairline hover:border-accent bg-surface/60 hover:bg-surface flex flex-col items-center justify-center gap-1 text-graphite hover:text-carbon cursor-pointer transition-colors">
                      {isUploadingMedia ? (
                        <Loader2 className="w-4 h-4 animate-spin text-accent" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                      <span className="text-[10px] font-mono font-semibold">
                        {isUploadingMedia ? 'Uploading...' : 'Add Images'}
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        multiple
                        onChange={handleCoverMediaUpload}
                        className="hidden"
                        disabled={isUploadingMedia}
                      />
                    </label>
                  </div>
                  <p className="text-[11px] text-graphite">
                    Select or drop multiple PNG, JPG, or WebP images. First image is used as the main cover thumbnail.
                  </p>
                </div>
              ) : (
                <label className="cursor-pointer flex items-center justify-center gap-2 py-2 text-xs text-graphite hover:text-carbon transition-colors">
                  <UploadCloud className="w-4 h-4 text-accent shrink-0" />
                  <span>
                    Drop one or multiple images here, or{' '}
                    <span className="text-accent underline font-semibold">select files</span>
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    multiple
                    onChange={handleCoverMediaUpload}
                    className="hidden"
                    disabled={isUploadingMedia}
                  />
                </label>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
            <div className="space-y-2">
              <label className="block text-xs font-mono uppercase text-graphite font-semibold">
                Tools Used <span className="font-normal lowercase">(optional)</span>
              </label>
              <input
                type="text"
                value={toolsInput}
                placeholder="Illustrator, Photoshop, Figma, Affinity"
                onChange={(e) => setToolsInput(e.target.value)}
                className="w-full bg-surface-secondary border border-hairline rounded-xl px-3.5 py-2.5 text-xs text-carbon focus:outline-hidden focus:border-accent"
              />
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Preferred studio software">
                {PREFERRED_STUDIO_SOFTWARE.map((software) => {
                  const isSelected = parsedToolsList.some((item) =>
                    isSameToolName(item, software)
                  );
                  return (
                    <button
                      key={software}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleTogglePreferredTool(software)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#D4FF38] border-[#D4FF38] text-[#111114]'
                          : 'bg-surface-secondary border-hairline text-graphite hover:text-carbon hover:border-accent/60'
                      }`}
                    >
                      {isSelected ? (
                        <Check className="w-3 h-3 shrink-0" />
                      ) : (
                        <Plus className="w-3 h-3 shrink-0 opacity-70" />
                      )}
                      <span>{software}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-mono uppercase text-graphite font-semibold">
                Tags <span className="font-normal lowercase">(optional)</span>
              </label>
              <input
                type="text"
                value={tagsInput}
                placeholder="Identity, Typography, Print"
                onChange={(e) => setTagsInput(e.target.value)}
                className="w-full bg-surface-secondary border border-hairline rounded-xl px-3.5 py-2.5 text-xs text-carbon focus:outline-hidden focus:border-accent"
              />
            </div>
          </div>

          {/* Case Study Visual Presentation Uploader */}
          <div className="border border-hairline rounded-2xl overflow-hidden bg-surface-secondary">
            <button
              type="button"
              onClick={() => setIsPresentationExpanded((prev) => !prev)}
              className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-accent" />
                <span className="font-display text-sm font-bold text-carbon">
                  Case Study Presentation
                </span>
                {presentationSlides.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-surface border border-hairline text-graphite">
                    {presentationSlides.length}{' '}
                    {presentationSlides.length === 1 ? 'board' : 'boards'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-graphite font-mono">
                <span>{isPresentationExpanded ? 'Collapse' : 'Expand'}</span>
                {isPresentationExpanded ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </div>
            </button>

            {isPresentationExpanded && (
              <div className="p-4 sm:p-5 border-t border-hairline space-y-4 bg-surface animate-in fade-in duration-150">
                <p className="text-[11px] text-graphite leading-relaxed">
                  Design your case study presentation in Figma, Illustrator, Photoshop, or Canva, then export and upload your slides or long-form boards here in order. Boards display uncropped at full width.
                </p>

                {/* Multi-file Dropzone */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDragActive(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsDragActive(false);
                  }}
                  onDrop={handleDropSlides}
                  className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
                    isDragActive
                      ? 'border-accent bg-accent/5'
                      : 'border-hairline bg-surface-secondary/60 hover:border-accent/60'
                  }`}
                >
                  {slideUploadProgress ? (
                    <div className="flex flex-col items-center justify-center gap-2 py-2">
                      <Loader2 className="w-5 h-5 text-accent animate-spin" />
                      <p className="text-xs font-semibold text-carbon">{slideUploadProgress}</p>
                    </div>
                  ) : (
                    <label className="cursor-pointer flex flex-col items-center gap-2">
                      <div className="w-10 h-10 rounded-full bg-surface border border-hairline flex items-center justify-center text-accent">
                        <UploadCloud className="w-5 h-5" />
                      </div>
                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold text-carbon">
                          Drop presentation boards here, or{' '}
                          <span className="text-accent underline">browse files</span>
                        </p>
                        <p className="text-[11px] text-graphite">
                          Select one or multiple PNG, JPG, or WebP boards (up to 20 MB each)
                        </p>
                      </div>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        multiple
                        onChange={handlePresentationFilesChange}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                {/* Add Board by URL */}
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <ImageIcon className="w-3.5 h-3.5 text-graphite absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="url"
                      value={slideUrlInput}
                      placeholder="Or paste a board image URL (https://...)"
                      onChange={(e) => setSlideUrlInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddSlideByUrl();
                        }
                      }}
                      className="w-full bg-surface-secondary border border-hairline rounded-xl pl-8 pr-3 py-2 text-xs text-carbon focus:outline-hidden focus:border-accent"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddSlideByUrl}
                    disabled={!slideUrlInput.trim()}
                    className="shrink-0 inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-surface-secondary border border-hairline hover:border-accent text-xs font-semibold text-carbon disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Board</span>
                  </button>
                </div>

                {/* Ordered Slide List & Layout Toggle */}
                {presentationSlides.length > 0 && (
                  <div className="space-y-3 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-mono uppercase text-graphite font-semibold">
                        Presentation Sequence ({presentationSlides.length})
                      </span>

                      <div className="inline-flex p-0.5 rounded-full bg-surface-secondary border border-hairline text-[11px]">
                        <button
                          type="button"
                          onClick={() => setPresentationLayout('seamless')}
                          className={`px-3 py-1 rounded-full font-semibold transition-colors cursor-pointer ${
                            presentationLayout === 'seamless'
                              ? 'bg-[#111114] text-white dark:bg-white dark:text-[#111114]'
                              : 'text-graphite hover:text-carbon'
                          }`}
                        >
                          Seamless Flow
                        </button>
                        <button
                          type="button"
                          onClick={() => setPresentationLayout('spaced')}
                          className={`px-3 py-1 rounded-full font-semibold transition-colors cursor-pointer ${
                            presentationLayout === 'spaced'
                              ? 'bg-[#111114] text-white dark:bg-white dark:text-[#111114]'
                              : 'text-graphite hover:text-carbon'
                          }`}
                        >
                          Spaced Slides
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {presentationSlides.map((slide, idx) => (
                        <div
                          key={slide.id || `${slide.url}-${idx}`}
                          className="flex items-center gap-3 p-2.5 rounded-2xl bg-surface-secondary border border-hairline"
                        >
                          <span className="w-6 text-center font-mono text-[11px] font-bold text-graphite shrink-0">
                            {String(idx + 1).padStart(2, '0')}
                          </span>

                          <div className="w-16 h-12 rounded-lg overflow-hidden bg-surface border border-hairline shrink-0">
                            <img
                              src={slide.url}
                              alt={`Presentation board ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          </div>

                          <input
                            type="text"
                            value={slide.caption || ''}
                            placeholder="Optional caption (leave blank for clean board)"
                            onChange={(e) =>
                              handleSlideCaptionChange(slide.id, idx, e.target.value)
                            }
                            className="flex-1 min-w-0 bg-surface border border-hairline rounded-lg px-2.5 py-1.5 text-xs text-carbon focus:outline-hidden focus:border-accent"
                          />

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleMoveSlide(idx, -1)}
                              disabled={idx === 0}
                              aria-label={`Move board ${idx + 1} up`}
                              title="Move up"
                              className="p-1.5 rounded-lg text-graphite hover:text-carbon hover:bg-surface disabled:opacity-30 cursor-pointer transition-colors"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveSlide(idx, 1)}
                              disabled={idx === presentationSlides.length - 1}
                              aria-label={`Move board ${idx + 1} down`}
                              title="Move down"
                              className="p-1.5 rounded-lg text-graphite hover:text-carbon hover:bg-surface disabled:opacity-30 cursor-pointer transition-colors"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveSlide(idx)}
                              aria-label={`Remove board ${idx + 1}`}
                              title="Remove board"
                              className="p-1.5 rounded-lg text-graphite hover:text-red-600 hover:bg-red-500/10 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Optional External Presentation Link */}
                <div className="pt-2 border-t border-hairline space-y-1.5">
                  <label className="block text-[11px] font-mono uppercase text-graphite font-semibold">
                    External Presentation Link <span className="font-normal lowercase">(optional)</span>
                  </label>
                  <div className="relative">
                    <Link2 className="w-3.5 h-3.5 text-graphite absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="url"
                      value={presentationLink}
                      placeholder="https://figma.com/..., Canva, Behance, or PDF deck link"
                      onChange={(e) => setPresentationLink(e.target.value)}
                      className="w-full bg-surface-secondary border border-hairline rounded-xl pl-8 pr-3.5 py-2 text-xs text-carbon focus:outline-hidden focus:border-accent"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isBusy}
              className="px-4 py-2 rounded-full border border-hairline text-xs font-semibold text-carbon hover:bg-surface-secondary cursor-pointer transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isBusy}
              className="btn-tactile px-6 py-2 rounded-full bg-[#D4FF38] hover:bg-[#C4F024] text-[#111114] text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {isSaving ? 'Saving...' : project ? 'Save Changes' : 'Publish Work'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface PortfolioDeleteModalProps {
  project: { id: string; title: string } | null;
  onClose: () => void;
  onDeleted?: (projectId: string) => void;
}

export const PortfolioDeleteModal: React.FC<PortfolioDeleteModalProps> = ({
  project,
  onClose,
  onDeleted,
}) => {
  const { currentUser, deletePortfolioProject } = useApp();
  const isAdmin = currentUser?.role === 'admin';

  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
  }, [project?.id]);

  useEffect(() => {
    if (!project) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [project, isDeleting, onClose]);

  if (!project || !isAdmin) return null;

  const handleConfirm = async () => {
    if (!isAdmin) return;
    setIsDeleting(true);
    setError(null);
    try {
      const res = await deletePortfolioProject(project.id);
      if (res && !res.success) {
        setError(res.error || 'Failed to delete portfolio project.');
        return;
      }
      onDeleted?.(project.id);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Failed to delete portfolio project.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      onClick={() => !isDeleting && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-portfolio-work-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-surface border border-hairline rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-in zoom-in-95 duration-150"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-950/60 border border-red-200 dark:border-red-900/50 flex items-center justify-center shrink-0 text-red-600 dark:text-red-400">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3
              id="delete-portfolio-work-title"
              className="font-display text-base sm:text-lg font-bold text-carbon"
            >
              Delete Portfolio Work
            </h3>
            <p className="text-xs sm:text-sm text-graphite leading-relaxed">
              Are you sure you want to delete{' '}
              <span className="font-semibold text-carbon">"{project.title}"</span>? This
              work will be permanently removed from the studio portfolio.
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 text-xs rounded-xl border border-red-200 dark:border-red-900/50">
            {error}
          </div>
        )}

        <div className="pt-2 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="px-4 py-2 rounded-full border border-hairline text-xs font-semibold text-carbon hover:bg-surface-secondary transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isDeleting}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 shadow-xs"
          >
            {isDeleting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Deleting...</span>
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Work</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
