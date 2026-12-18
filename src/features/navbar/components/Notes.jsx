import Markdown from 'react-markdown';
import variables from 'config/variables';
import { memo, useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useT } from 'contexts';

import {
  MdContentCopy,
  MdAssignment,
  MdPushPin,
  MdDownload,
  MdOpenInFull,
  MdClose,
  MdAdd,
  MdDelete,
  MdFileDownload,
  MdVisibility,
  MdEdit,
} from 'react-icons/md';
import { RiUnpinLine } from 'react-icons/ri';
import { useFloating, shift } from '@floating-ui/react-dom';
import { toast } from 'react-toastify';
import { Tooltip } from 'components/Elements';
import { Textarea } from 'components/Form/Settings';

import { saveFile } from 'utils/saveFile';
import EventBus from 'utils/eventbus';

// Optional Markdown renderer: install `react-markdown` to enable rich preview,
// or leave uninstalled to safely fall back to plain text preview.
let ReactMarkdown = null;
try {
  // eslint-disable-next-line global-require
  ReactMarkdown = require('react-markdown').default;
} catch {
  ReactMarkdown = null;
}

const STORAGE_KEY = 'notesList';
const LEGACY_KEY = 'notes';
const PINNED_KEY = 'notesPinned';
const UNDO_WINDOW_MS = 30000;

const sanitizeText = (text = '') => text.replace(/\\u201[cd]/g, '"');

const createNote = (content = '', overrides = {}) => ({
  id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  content: sanitizeText(content),
  updatedAt: Date.now(),
  pinned: false,
  ...overrides,
});

const getFirstLineTitle = (content = '') => {
  const firstNonEmpty = content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);

  if (!firstNonEmpty) return 'Untitled note';

  const cleaned = firstNonEmpty
    .replace(/^#{1,6}\s+/, '')
    .replace(/^[-*+]\s+(\[[ xX]\]\s+)?/, '')
    .replace(/^\d+\.\s+/, '')
    .replace(/[*_`~]/g, '')
    .trim();

  return cleaned || 'Untitled note';
};

const sortNotes = (notes = []) =>
  [...notes].sort((a, b) => {
    const aPinned = Boolean(a.pinned);
    const bPinned = Boolean(b.pinned);
    if (aPinned !== bPinned) return aPinned ? -1 : 1;
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });

const handleTogglePinNote = (noteId, e) => {
  e?.stopPropagation();
  const updated = latestNotesRef.current.map((note) =>
    note.id === noteId
      ? { ...note, pinned: !Boolean(note.pinned) } // keep updatedAt intact
      : note
  );
  persistNotes(updated);
};

const getInitialNotes = () => {
  try {
    const rawList = localStorage.getItem(STORAGE_KEY);
    if (rawList) {
      const parsed = JSON.parse(rawList);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map((n) => ({
          id: n.id || createNote().id,
          content: sanitizeText(n.content || ''),
          updatedAt: typeof n.updatedAt === 'number' ? n.updatedAt : Date.now(),
          pinned: Boolean(n.pinned),
        }));
      }
    }
  } catch {
    // Fall through to legacy migration
  }

  const legacyContent = sanitizeText(localStorage.getItem(LEGACY_KEY) || '');
  const migrated = [createNote(legacyContent)];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
  return migrated;
};

const Notes = ({ notesRef, floatRef, position, xPosition, yPosition }) => {
  const t = useT();

  const [notesList, setNotesList] = useState(getInitialNotes);
  const sortedNotes = useMemo(() => sortNotes(notesList), [notesList]);

  const [activeId, setActiveId] = useState(() => sortNotes(getInitialNotes())[0]?.id);
  const [showNotes, setShowNotes] = useState(() => localStorage.getItem(PINNED_KEY) === 'true');
  const [isExpanded, setIsExpanded] = useState(false);
  const [isPreview, setIsPreview] = useState(false);
  const [zoomFontSize, setZoomFontSize] = useState('1.2rem');

  const latestNotesRef = useRef(notesList);
  latestNotesRef.current = notesList;

  const hoverCloseTimerRef = useRef(null);
  const editorTextareaRef = useRef(null);

  const activeNote = useMemo(
    () => sortedNotes.find((n) => n.id === activeId) || sortedNotes[0],
    [sortedNotes, activeId]
  );

  const persistNotes = useCallback((nextNotes) => {
    const normalized = Array.isArray(nextNotes) && nextNotes.length > 0 ? nextNotes : [createNote('')];
    latestNotesRef.current = normalized;
    setNotesList(normalized);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  }, []);

  // Navbar zoom refresh listener
  useEffect(() => {
    const updateZoom = () => {
      setZoomFontSize(`${Number(((localStorage.getItem('zoomNavbar') || 100) / 100) * 1.2)}rem`);
    };

    const handleRefresh = (data) => {
      if (data === 'navbar') {
        updateZoom();
      }
    };

    updateZoom();
    EventBus.on('refresh', handleRefresh);
    return () => {
      EventBus.off('refresh', handleRefresh);
    };
  }, []);

  // Cross-tab synchronization
  useEffect(() => {
    const handleStorage = (e) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed) && parsed.length > 0) {
            latestNotesRef.current = parsed;
            setNotesList(parsed);
          }
        } catch {
          // Ignore malformed storage payload
        }
      } else if (e.key === PINNED_KEY) {
        const pinned = e.newValue === 'true';
        setShowNotes(pinned || isExpanded);
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [isExpanded]);

  // Keyboard shortcuts when expanded (Esc to close, Alt+N new note, Alt+E toggle markdown preview)
  useEffect(() => {
    if (!isExpanded) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsExpanded(false);
        setShowNotes(localStorage.getItem(PINNED_KEY) === 'true');
      } else if (e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleAddNote();
      } else if (e.altKey && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        setIsPreview((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  useEffect(() => {
    return () => {
      if (hoverCloseTimerRef.current) {
        clearTimeout(hoverCloseTimerRef.current);
      }
    };
  }, []);

  const focusEditor = () => {
    requestAnimationFrame(() => {
      editorTextareaRef.current?.focus();
    });
  };

  const handleSetNotes = (e) => {
    if (!activeNote) return;
    const now = Date.now();
    const updated = latestNotesRef.current.map((note) =>
      note.id === activeNote.id
        ? { ...note, content: e.target.value, updatedAt: now }
        : note
    );
    persistNotes(updated);
  };

  const handleAddNote = () => {
    const fresh = createNote('', { updatedAt: Date.now() });
    const updated = [fresh, ...latestNotesRef.current];
    persistNotes(updated);
    setActiveId(fresh.id);
    setIsPreview(false);
    focusEditor();
  };

  const handleTogglePinNote = (noteId, e) => {
    e?.stopPropagation();
    const now = Date.now();
    const updated = latestNotesRef.current.map((note) =>
      note.id === noteId ? { ...note, pinned: !note.pinned, updatedAt: now } : note
    );
    persistNotes(updated);
  };

  const handleDeleteNote = (noteId, e) => {
    e?.stopPropagation();
    const current = latestNotesRef.current;
    const target = current.find((n) => n.id === noteId);
    if (!target) return;

    const remaining = current.filter((n) => n.id !== noteId);
    let nextList = remaining;
    let nextActiveId = activeId;

    if (remaining.length === 0) {
      const replacement = createNote('');
      nextList = [replacement];
      nextActiveId = replacement.id;
    } else if (activeId === noteId) {
      nextActiveId = sortNotes(remaining)[0].id;
    }

    persistNotes(nextList);
    setActiveId(nextActiveId);

    const snapshotDeletedNote = { ...target };

    toast(
      ({ closeToast }) => (
        <div className="notes-undo-toast" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span>Deleted "{getFirstLineTitle(snapshotDeletedNote.content)}"</span>
          <button
            type="button"
            className="notes-undo-btn"
            onClick={() => {
              const withoutDupes = latestNotesRef.current.filter((n) => n.id !== snapshotDeletedNote.id);
              const restored = [snapshotDeletedNote, ...withoutDupes];
              persistNotes(restored);
              setActiveId(snapshotDeletedNote.id);
              closeToast();
            }}
          >
            Undo
          </button>
        </div>
      ),
      { autoClose: UNDO_WINDOW_MS }
    );
  };

  const handleShowNotes = () => {
    if (hoverCloseTimerRef.current) {
      clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    setShowNotes(true);
  };

  const handleHideNotes = () => {
    if (isExpanded) return;
    if (hoverCloseTimerRef.current) {
      clearTimeout(hoverCloseTimerRef.current);
    }
    hoverCloseTimerRef.current = setTimeout(() => {
      setShowNotes(localStorage.getItem(PINNED_KEY) === 'true');
    }, 150);
  };

  const handleOpenFullView = () => {
    if (hoverCloseTimerRef.current) {
      clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    setShowNotes(true);
    setIsExpanded(true);
    focusEditor();
  };

  const handleCloseFullView = () => {
    setIsExpanded(false);
    setIsPreview(false);
    setShowNotes(localStorage.getItem(PINNED_KEY) === 'true');
  };

  const handlePinPopover = () => {
    variables.stats.postEvent('feature', 'Notes pin');
    const notesPinned = localStorage.getItem(PINNED_KEY) === 'true';
    localStorage.setItem(PINNED_KEY, !notesPinned);
    setShowNotes(!notesPinned);
  };

  const handleCopy = () => {
    const content = activeNote?.content || '';
    variables.stats.postEvent('feature', 'Notes copied');
    navigator.clipboard.writeText(content);
    toast(t('toasts.notes'));
  };

  const handleDownloadActive = () => {
    const content = activeNote?.content || '';
    if (!content) return;
    variables.stats.postEvent('feature', 'Notes download');
    const safeTitle =
      getFirstLineTitle(content)
        .toLowerCase()
        .replace(/[^a-z0-9]+/gi, '-')
        .replace(/^-|-$/g, '') || 'mue-note';
    saveFile(content, `${safeTitle}.txt`, 'text/plain');
  };

  const handleExportAll = () => {
    variables.stats.postEvent('feature', 'Notes export all');
    const exportPayload = {
      exportedAt: new Date().toISOString(),
      notes: sortedNotes,
    };
    saveFile(JSON.stringify(exportPayload, null, 2), 'mue-notes-export.json', 'application/json');
  };

  const currentContent = activeNote?.content || '';

  return (
    <div
      className="notes"
      onMouseEnter={handleShowNotes}
      onMouseLeave={handleHideNotes}
      onFocus={handleShowNotes}
    >
      <button
        className="navbarButton"
        onClick={handleOpenFullView}
        onFocus={handleShowNotes}
        ref={notesRef}
        style={{ fontSize: zoomFontSize }}
        aria-label={t('widgets.navbar.notes.title')}
      >
        <MdAssignment className="topicons" />
      </button>

      {showNotes && !isExpanded && (
        <span
          className="notesContainer"
          ref={floatRef}
          style={{
            position: position,
            top: yPosition ?? '44',
            left: xPosition ?? '',
          }}
        >
          <div className="flexNotes">
            <button
              type="button"
              className="topBarNotes"
              style={{ display: 'flex', width: '100%', cursor: 'pointer' }}
              onClick={handleOpenFullView}
              title="Open full notes"
            >
              <MdAssignment />
              <span>{t('widgets.navbar.notes.title')}</span>
            </button>

            <div className="notes-buttons">
              <Tooltip title={t('widgets.navbar.todo.pin')}>
                <button type="button" onClick={handlePinPopover}>
                  <MdPushPin />
                </button>
              </Tooltip>
              <Tooltip title={t('widgets.quote.copy')}>
                <button type="button" onClick={handleCopy} disabled={currentContent === ''}>
                  <MdContentCopy />
                </button>
              </Tooltip>
              <Tooltip title={t('widgets.background.download')}>
                <button type="button" onClick={handleDownloadActive} disabled={currentContent === ''}>
                  <MdDownload />
                </button>
              </Tooltip>
              <Tooltip title="Expand notes">
                <button type="button" onClick={handleOpenFullView}>
                  <MdOpenInFull />
                </button>
              </Tooltip>
            </div>

            <Textarea
              ref={editorTextareaRef}
              placeholder={t('widgets.navbar.notes.placeholder')}
              value={currentContent}
              onChange={handleSetNotes}
              minRows={5}
            />
          </div>
        </span>
      )}

      {isExpanded && (
        <div
          className="notesExpandedBackdrop"
          onClick={handleCloseFullView}
          role="dialog"
          aria-modal="true"
          aria-label={t('widgets.navbar.notes.title')}
        >
          <div className="notesExpandedModal" onClick={(e) => e.stopPropagation()}>
            <aside className="notesSidebar">
              <div className="notesSidebarHeader">
                <span className="notesSidebarTitle">{t('widgets.navbar.notes.title')}</span>
                <div className="notesSidebarActions">
                  <Tooltip title="New note (Alt+N)">
                    <button type="button" onClick={handleAddNote} aria-label="New note">
                      <MdAdd />
                    </button>
                  </Tooltip>
                  <Tooltip title="Export all notes">
                    <button type="button" onClick={handleExportAll} aria-label="Export all notes">
                      <MdFileDownload />
                    </button>
                  </Tooltip>
                </div>
              </div>

              <ul className="notesList">
                {sortedNotes.map((note) => {
                  const isSelected = note.id === activeNote?.id;
                  return (
                    <li
                      key={note.id}
                      className={`notesListItem ${isSelected ? 'active' : ''} ${note.pinned ? 'pinned' : ''}`}
                      onClick={() => {
                        setActiveId(note.id);
                        setIsPreview(false);
                      }}
                    >
                      <span className="notesListItemTitle">{getFirstLineTitle(note.content)}</span>
                      <span className="notesListItemControls">
                        <button
                          type="button"
                          className={note.pinned ? 'is-pinned' : ''}
                          onClick={(e) => handleTogglePinNote(note.id, e)}
                          title={note.pinned ? 'Unpin note' : 'Pin note to top'}
                          aria-label={note.pinned ? 'Unpin note' : 'Pin note to top'}
                        >
                          {note.pinned ? <MdPushPin /> : <RiUnpinLine />}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteNote(note.id, e)}
                          title="Delete note"
                          aria-label="Delete note"
                        >
                          <MdDelete />
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </aside>

            <main className="notesEditorPane">
              <div className="notesEditorToolbar">
                <span className="notesActiveHeading">{getFirstLineTitle(currentContent)}</span>
                <div className="notes-buttons">
                  <Tooltip title={isPreview ? 'Edit note (Alt+E)' : 'Preview Markdown (Alt+E)'}>
                    <button
                      type="button"
                      onClick={() => setIsPreview((prev) => !prev)}
                    >
                      {isPreview ? <MdEdit /> : <MdVisibility />}
                    </button>
                  </Tooltip>
                  <Tooltip title={t('widgets.quote.copy')}>
                    <button type="button" onClick={handleCopy} disabled={currentContent === ''}>
                      <MdContentCopy />
                    </button>
                  </Tooltip>
                  <Tooltip title={t('widgets.background.download')}>
                    <button type="button" onClick={handleDownloadActive} disabled={currentContent === ''}>
                      <MdDownload />
                    </button>
                  </Tooltip>
                  <Tooltip title="Close (Esc)">
                    <button type="button" onClick={handleCloseFullView} aria-label="Close">
                      <MdClose />
                    </button>
                  </Tooltip>
                </div>
              </div>

              {isPreview ? (
                <div className="notesMarkdownPreview">
                  <Markdown>{currentContent}</Markdown>
                </div>
              ) : (
                <Textarea
                  ref={editorTextareaRef}
                  placeholder={t('widgets.navbar.notes.placeholder')}
                  value={currentContent}
                  onChange={handleSetNotes}
                  minRows={12}
                />
              )}
            </main>
          </div>
        </div>
      )}
    </div>
  );
};

function NotesWrapper() {
  const [reference, setReference] = useState(null);

  const { x, y, refs, strategy } = useFloating({
    placement: 'bottom',
    middleware: [shift()],
    elements: { reference },
  });

  return (
    <Notes
      notesRef={setReference}
      floatRef={refs.setFloating}
      position={strategy}
      xPosition={x}
      yPosition={y}
    />
  );
}

const MemoizedNotesWrapper = memo(NotesWrapper);
export { MemoizedNotesWrapper as default, MemoizedNotesWrapper as Notes };
