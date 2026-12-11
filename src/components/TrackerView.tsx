import React, { useState } from 'react';
import {
  AlertTriangle,
  Download,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { ApplicationStatus, TrackedApplication } from '../types/internpilot';
import { downloadTrackerCsv } from '../utils/exportTrackerCsv';
import {
  VALID_STATUSES,
  filterTrackedApplications,
} from '../utils/trackerStorage';

interface TrackerViewProps {
  applications: TrackedApplication[];
  corruptedStorageError: string | null;
  trackerActionError: string | null;
  onAddApplication: (company: string, role: string, score: number, status: ApplicationStatus, details?: Pick<TrackedApplication, 'deadline' | 'followUpDate' | 'jobLink' | 'notes'>) => boolean;
  onUpdateStatus: (id: string, status: ApplicationStatus) => void;
  onUpdateDetails: (id: string, details: Partial<Pick<TrackedApplication, 'deadline' | 'followUpDate' | 'jobLink' | 'notes'>>) => boolean;
  onDeleteApplication: (id: string) => void;
  onResetCorruptedStorage: () => void;
  onNavigateAnalyze: () => void;
}

export const TrackerView: React.FC<TrackerViewProps> = ({
  applications,
  corruptedStorageError,
  trackerActionError,
  onAddApplication,
  onUpdateStatus,
  onUpdateDetails,
  onDeleteApplication,
  onResetCorruptedStorage,
  onNavigateAnalyze,
}) => {
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  // Manual entry form fields
  const [companyInput, setCompanyInput] = useState('');
  const [roleInput, setRoleInput] = useState('');
  const [scoreInput, setScoreInput] = useState('80');
  const [statusInput, setStatusInput] = useState<ApplicationStatus>('Saved');
  const [deadlineInput, setDeadlineInput] = useState('');
  const [followUpDateInput, setFollowUpDateInput] = useState('');
  const [jobLinkInput, setJobLinkInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [editingDetailsId, setEditingDetailsId] = useState<string | null>(null);
  const [detailDraft, setDetailDraft] = useState({ deadline: '', followUpDate: '', jobLink: '', notes: '' });
  const [detailsError, setDetailsError] = useState<string | null>(null);

  const filteredApps = filterTrackedApplications(applications, statusFilter, searchQuery);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCompany = companyInput.trim();
    const trimmedRole = roleInput.trim();
    const numScore = Number(scoreInput);

    if (!trimmedCompany || !trimmedRole) {
      setFormError('Both Company Name and Internship Role are required.');
      return;
    }
    if (!Number.isFinite(numScore) || numScore < 0 || numScore > 100) {
      setFormError('Fit Score must be a number between 0 and 100.');
      return;
    }

    if (jobLinkInput.trim()) {
      try {
        const parsedLink = new URL(jobLinkInput.trim());
        if (parsedLink.protocol !== 'http:' && parsedLink.protocol !== 'https:') throw new Error('Invalid protocol');
      } catch {
        setFormError('Job link must be a valid http or https URL.');
        return;
      }
    }

    const saved = onAddApplication(trimmedCompany, trimmedRole, Math.round(numScore), statusInput, {
      deadline: deadlineInput || undefined,
      followUpDate: followUpDateInput || undefined,
      jobLink: jobLinkInput.trim() || undefined,
      notes: notesInput.trim() || undefined,
    });
    if (!saved) return;
    setCompanyInput('');
    setRoleInput('');
    setScoreInput('80');
    setStatusInput('Saved');
    setDeadlineInput('');
    setFollowUpDateInput('');
    setJobLinkInput('');
    setNotesInput('');
    setFormError(null);
    setShowAddForm(false);
  };

  const startEditingDetails = (app: TrackedApplication) => {
    setEditingDetailsId(app.id);
    setDetailDraft({
      deadline: app.deadline || '',
      followUpDate: app.followUpDate || '',
      jobLink: app.jobLink || '',
      notes: app.notes || '',
    });
    setDetailsError(null);
  };

  const handleSaveDetails = (event: React.FormEvent, id: string) => {
    event.preventDefault();
    if (detailDraft.jobLink.trim()) {
      try {
        const parsedLink = new URL(detailDraft.jobLink.trim());
        if (parsedLink.protocol !== 'http:' && parsedLink.protocol !== 'https:') throw new Error('Invalid protocol');
      } catch {
        setDetailsError('Job link must be a valid http or https URL.');
        return;
      }
    }
    const saved = onUpdateDetails(id, {
      deadline: detailDraft.deadline,
      followUpDate: detailDraft.followUpDate,
      jobLink: detailDraft.jobLink.trim(),
      notes: detailDraft.notes.trim(),
    });
    if (!saved) return;
    setEditingDetailsId(null);
    setDetailsError(null);
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('en-IN', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="ip-tracker space-y-8 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100">
            Internship Application Tracker
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>
              Tracker details stay in this browser: company, role, score, status, dates, job link and notes. CV and job-description text are not stored here.
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => downloadTrackerCsv(applications)} disabled={applications.length === 0}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
            <Download className="h-4 w-4" /> Export CSV
          </button>
        <button
          type="button"
          onClick={() => setShowAddForm(!showAddForm)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <Plus className="w-4 h-4" />
          <span>{showAddForm ? 'Close Form' : 'Log Application'}</span>
        </button>
        </div>
      </div>

      {/* Corrupted localStorage Warning Banner */}
      {corruptedStorageError && (
        <div
          role="alert"
          className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 dark:text-amber-200">
              <strong className="block font-semibold">Storage Integrity Warning</strong>
              <span>{corruptedStorageError}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onResetCorruptedStorage}
            className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium whitespace-nowrap shrink-0"
          >
            Reset Tracker Storage
          </button>
        </div>
      )}

      {trackerActionError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          <strong className="block font-semibold">Tracker was not saved</strong>
          <span>{trackerActionError}</span>
        </div>
      )}

      {/* Optional Manual Add Form */}
      {showAddForm && (
        <form
          onSubmit={handleManualSubmit}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Add Internship Application Entry
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Company Name
              </label>
              <input
                type="text"
                value={companyInput}
                onChange={(e) => setCompanyInput(e.target.value)}
                placeholder="e.g. Veridian Cloud Systems"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Internship Role
              </label>
              <input
                type="text"
                value={roleInput}
                onChange={(e) => setRoleInput(e.target.value)}
                placeholder="e.g. Software Engineering Intern"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Fit Score (0–100)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={scoreInput}
                onChange={(e) => setScoreInput(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Status
              </label>
              <select
                value={statusInput}
                onChange={(e) => setStatusInput(e.target.value as ApplicationStatus)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {VALID_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Application deadline</label>
              <input type="date" aria-label="Application deadline" value={deadlineInput} onChange={(e) => setDeadlineInput(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Follow-up date</label>
              <input type="date" aria-label="Follow-up date" value={followUpDateInput} onChange={(e) => setFollowUpDateInput(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Job post link</label>
              <input type="url" aria-label="Job post link" maxLength={2048} value={jobLinkInput} onChange={(e) => setJobLinkInput(e.target.value)} placeholder="https://company.com/jobs/..." className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
            </div>
            <div className="sm:col-span-2 lg:col-span-4">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Notes</label>
              <textarea aria-label="Application notes" value={notesInput} onChange={(e) => setNotesInput(e.target.value)} maxLength={2000} rows={2} placeholder="Recruiter contact, application details or next steps..." className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
            </div>
          </div>
          {formError && <p className="text-xs text-red-600 dark:text-red-400">{formError}</p>}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
            >
              Save Application
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
              statusFilter === 'ALL'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            All ({applications.length})
          </button>
          {VALID_STATUSES.map((st) => {
            const count = applications.filter((a) => a.status === st).length;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
                  statusFilter === st
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {st} ({count})
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by company or role..."
            aria-label="Filter applications by company or role"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* Applications Data Grid or Empty State */}
      {filteredApps.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-4">
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {applications.length === 0
                ? 'No Tracked Internship Applications Yet'
                : 'No Applications Match Current Filter'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              {applications.length === 0
                ? 'Run an analysis and click "Save to Application Tracker", or log an entry manually above.'
                : 'Try switching the status filter tab to "All" or clearing your search query.'}
            </p>
          </div>
          {applications.length === 0 && (
            <button
              type="button"
              onClick={onNavigateAnalyze}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors"
            >
              Analyze an Internship Post →
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/50">
                  <th className="py-3.5 px-4">Company</th>
                  <th className="py-3.5 px-4">Role</th>
                  <th className="py-3.5 px-4 text-right">Fit Score</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Created</th>
                  <th className="py-3.5 px-4">Updated</th>
                  <th className="py-3.5 px-4">Deadline / Follow-up</th>
                  <th className="py-3.5 px-4">Job Link / Notes</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {filteredApps.map((app) => (
                  <React.Fragment key={app.id}>
                  <tr className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                      {app.company}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300">
                      {app.role}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                      {app.score}/100
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        aria-label={`Change status for ${app.company}`}
                        value={app.status}
                        onChange={(e) =>
                          onUpdateStatus(app.id, e.target.value as ApplicationStatus)
                        }
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                      >
                        {VALID_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatDate(app.createdAt)}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {formatDate(app.updatedAt)}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400">
                      {app.deadline && <div>Deadline: {formatDate(app.deadline)}</div>}
                      {app.followUpDate && <div>Follow-up: {formatDate(app.followUpDate)}</div>}
                      {!app.deadline && !app.followUpDate && <span>—</span>}
                    </td>
                    <td className="max-w-56 py-3.5 px-4 text-xs text-slate-600 dark:text-slate-400">
                      {app.jobLink && <a href={app.jobLink} target="_blank" rel="noopener noreferrer" className="block font-medium text-blue-600 hover:underline dark:text-blue-400">Open job post</a>}
                      {app.notes && <p className="mt-1 max-w-56 truncate" title={app.notes}>{app.notes}</p>}
                      {!app.jobLink && !app.notes && <span>—</span>}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex flex-col items-end gap-1.5">
                      <button type="button" onClick={() => editingDetailsId === app.id ? setEditingDetailsId(null) : startEditingDetails(app)}
                        aria-label={`Edit details for ${app.company}`}
                        className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40">
                        <Pencil className="h-3.5 w-3.5" /> Edit details
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteApplication(app.id)}
                        aria-label={`Delete application for ${app.company}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                      </div>
                    </td>
                  </tr>
                  {editingDetailsId === app.id && (
                    <tr>
                      <td colSpan={9} className="bg-slate-50 px-4 py-4 dark:bg-slate-950">
                        <form onSubmit={(event) => handleSaveDetails(event, app.id)} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Application deadline</label>
                            <input type="date" aria-label={`Deadline for ${app.company}`} value={detailDraft.deadline} onChange={(e) => setDetailDraft((current) => ({ ...current, deadline: e.target.value }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Follow-up date</label>
                            <input type="date" aria-label={`Follow-up for ${app.company}`} value={detailDraft.followUpDate} onChange={(e) => setDetailDraft((current) => ({ ...current, followUpDate: e.target.value }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Job post link</label>
                            <input type="url" aria-label={`Job link for ${app.company}`} maxLength={2048} value={detailDraft.jobLink} onChange={(e) => setDetailDraft((current) => ({ ...current, jobLink: e.target.value }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                          </div>
                          <div className="sm:col-span-2 lg:col-span-4">
                            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Notes</label>
                            <textarea aria-label={`Notes for ${app.company}`} maxLength={2000} rows={2} value={detailDraft.notes} onChange={(e) => setDetailDraft((current) => ({ ...current, notes: e.target.value }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
                          </div>
                          {detailsError && <p role="alert" className="text-xs text-red-600 dark:text-red-400 sm:col-span-2 lg:col-span-4">{detailsError}</p>}
                          <div className="flex items-center justify-end gap-2 sm:col-span-2 lg:col-span-4">
                            <button type="button" onClick={() => setEditingDetailsId(null)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs dark:border-slate-700">Cancel</button>
                            <button type="submit" className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white">Save details</button>
                          </div>
                        </form>
                      </td>
                    </tr>
                  )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
