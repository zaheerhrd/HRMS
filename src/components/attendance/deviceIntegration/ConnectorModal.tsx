import React, { useState } from 'react';
import { X, Server, Copy, Check, ShieldCheck, MapPin } from 'lucide-react';

interface ConnectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: any) => Promise<any>;
  locationsList: { id: string; locationName: string }[];
  companyId: string;
}

export const ConnectorModal: React.FC<ConnectorModalProps> = ({
  isOpen,
  onClose,
  onSave,
  locationsList,
  companyId,
}) => {
  const [formData, setFormData] = useState({
    connectorCode: `CONN-${Math.floor(100 + Math.random() * 900)}`,
    connectorName: '',
    locationId: locationsList[0]?.id || '',
    syncIntervalMinutes: 30,
  });

  const [saving, setSaving] = useState(false);
  const [createdResult, setCreatedResult] = useState<any | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.connectorCode || !formData.connectorName) {
      setError('Please provide a connector code and friendly name.');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      const res = await onSave({
        ...formData,
        companyId,
      });
      setCreatedResult(res);
    } catch (err: any) {
      setError(err.message || 'Failed to create connector');
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = () => {
    if (createdResult?.apiKey) {
      navigator.clipboard.writeText(createdResult.apiKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-150">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-800 text-lg">
                {createdResult ? 'Site Connector Ready' : 'Add New Site Connector'}
              </h3>
              <p className="text-xs text-slate-500">
                {createdResult ? 'Copy your connector authentication key' : 'Deploy an edge attendance connector for remote branches'}
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setCreatedResult(null);
              onClose();
            }}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {createdResult ? (
          <div className="p-6 space-y-5">
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-semibold text-emerald-900">
                  Connector Registered Successfully!
                </h4>
                <p className="text-xs text-emerald-700 mt-0.5">
                  Paste this API key into the connector's <code>config.json</code> on the local PC at this site.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Connector API Key
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={createdResult.apiKey}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl text-slate-800 focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-xl hover:bg-slate-800 transition-colors flex items-center gap-1.5 shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="text-[11px] text-slate-400">
                Keep this key secret. The edge daemon uses it to authenticate batch punches securely.
              </p>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600 space-y-1">
              <p><strong>Connector Code:</strong> {createdResult.connectorCode}</p>
              <p><strong>Assigned Location:</strong> {locationsList.find(l => l.id === createdResult.locationId)?.locationName || 'General'}</p>
              <p><strong>Next Step:</strong> Download the connector package from the Rollout Guide tab and run <code>run-agent.bat</code>.</p>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setCreatedResult(null);
                  onClose();
                }}
                className="px-5 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-xl shadow-xs transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {error && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl">
                {error}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Connector Code <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.connectorCode}
                onChange={(e) => setFormData({ ...formData, connectorCode: e.target.value.toUpperCase() })}
                placeholder="e.g. CONN-LOC3-01"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Connector Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.connectorName}
                onChange={(e) => setFormData({ ...formData, connectorName: e.target.value })}
                placeholder="e.g. Location 3 Windows PC Agent"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Assigned Location
              </label>
              <select
                value={formData.locationId}
                onChange={(e) => setFormData({ ...formData, locationId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-hidden bg-white"
              >
                <option value="">Select Location</option>
                {locationsList.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.locationName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Target Sync Interval (Minutes)
              </label>
              <input
                type="number"
                min={5}
                max={120}
                value={formData.syncIntervalMinutes}
                onChange={(e) => setFormData({ ...formData, syncIntervalMinutes: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                {saving ? 'Creating...' : 'Create & Generate Key'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
