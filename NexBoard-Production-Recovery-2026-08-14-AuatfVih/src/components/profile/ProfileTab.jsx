import React, { useState, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { Camera, User, Mail, Palette, Save, Check, Trash2 } from "lucide-react";

const USER_COLORS = ["#ef4444","#f97316","#eab308","#22c55e","#06b6d4","#3b82f6","#8b5cf6","#ec4899","#14b8a6","#f59e0b","#1e3a5f","#0f172a"];

export default function ProfileTab({ user, onUpdate }) {
  const [name, setName] = useState(user.full_name || "");
  const [selectedColor, setSelectedColor] = useState(user.profile_color || "#8b5cf6");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const fileRef = useRef(null);

  const handleSave = async () => {
    setSaving(true);
    await base44.auth.updateMe({ full_name: name, profile_color: selectedColor });
    onUpdate(u => ({ ...u, full_name: name, profile_color: selectedColor }));
    setSaving(false); setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    const { file_url, asset_id } = await base44.integrations.Core.UploadFile({ file });
    await base44.auth.updateMe({ avatar_asset_id: asset_id });
    onUpdate(u => ({ ...u, profile_picture: file_url, avatar_asset_id: asset_id }));
    setUploading(false);
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== "DELETE") return;
    setDeleteLoading(true);
    try {
      await base44.functions.invoke("deleteAccount", {});
      base44.auth.logout("/");
    } catch (e) {
      setDeleteLoading(false);
      alert("Error deleting account: " + e.message);
    }
  };

  const initials = (user.full_name || user.email || "U").split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="h-24 relative" style={{ background: `linear-gradient(135deg, ${selectedColor}30, ${selectedColor}12)` }}>
        <div className="absolute inset-0" style={{ backgroundImage: "radial-gradient(circle,#e2e8f0 1px,transparent 1px)", backgroundSize: "20px 20px" }} />
      </div>
      <div className="px-8 pb-8">
        <div className="flex items-end justify-between -mt-12 mb-6">
          <div className="relative">
            <div className="w-24 h-24 rounded-2xl border-4 border-white shadow-lg overflow-hidden flex items-center justify-center"
              style={{ background: user.profile_picture ? undefined : `linear-gradient(135deg, ${selectedColor}, ${selectedColor}aa)` }}>
              {user.profile_picture
                ? <img src={user.profile_picture} className="w-full h-full object-cover" alt="" />
                : <span className="text-white text-2xl font-bold">{initials}</span>}
              {uploading && (
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                </div>
              )}
            </div>
            <button onClick={() => fileRef.current?.click()}
              className="absolute -bottom-2 -right-2 w-8 h-8 bg-white border border-gray-200 rounded-xl shadow-sm flex items-center justify-center hover:bg-gray-50 transition-colors">
              <Camera className="w-3.5 h-3.5 text-gray-600" />
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
          </div>
          <button onClick={handleSave} disabled={saving}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${saved ? "bg-green-50 text-green-600 border border-green-200" : "text-white"}`}
            style={saved ? {} : { background: "linear-gradient(135deg,#1e3a5f,#7c3aed)" }}>
            {saved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            {saved ? "Saved!" : saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
        <div className="space-y-6">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
              <User className="w-4 h-4 text-gray-400" /> Display Name
            </label>
            <input value={name} onChange={e => setName(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleSave()}
              className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-purple-200 focus:border-purple-300"
              placeholder="Your full name" />
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
              <Mail className="w-4 h-4 text-gray-400" /> Email Address
            </label>
            <div className="w-full px-4 py-3 rounded-xl border border-gray-100 bg-gray-50 text-sm text-gray-500">{user.email}</div>
            <p className="text-xs text-gray-400 mt-1">Email is managed by your auth provider.</p>
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
              <Palette className="w-4 h-4 text-gray-400" /> Collaboration Cursor Color
            </label>
            <p className="text-xs text-gray-400 mb-3">This color identifies your cursor on shared boards.</p>
            <div className="flex gap-2 flex-wrap">
              {USER_COLORS.map(c => (
                <button key={c} onClick={() => setSelectedColor(c)}
                  className="w-8 h-8 rounded-full transition-all hover:scale-110 active:scale-95"
                  style={{ background: c, boxShadow: selectedColor === c ? `0 0 0 3px white, 0 0 0 5px ${c}` : "none" }} />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Danger Zone */}
      <div className="mt-6 bg-white rounded-2xl border border-red-100 shadow-sm overflow-hidden">
        <div className="px-8 py-5">
          <h3 className="text-sm font-bold text-red-600 mb-1">Danger Zone</h3>
          <p className="text-xs text-gray-500 mb-4">Permanently delete your account and all associated data. This cannot be undone.</p>
          <button onClick={() => setShowDeleteConfirm(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl border border-red-200 text-sm font-semibold text-red-600 hover:bg-red-50 transition-all">
            <Trash2 className="w-4 h-4" /> Delete Account
          </button>
        </div>
      </div>

      {/* Delete Confirm Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-2xl shadow-xl p-6 max-w-md w-full">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center">
                <Trash2 className="w-5 h-5 text-red-500" />
              </div>
              <h3 className="font-bold text-gray-900">Delete Account</h3>
            </div>
            <p className="text-sm text-gray-600 mb-4">
              This will permanently delete your account, all workspaces, and cancel any active subscriptions. <strong>This cannot be undone.</strong>
            </p>
            <p className="text-xs text-gray-500 mb-2">Type <strong>DELETE</strong> to confirm:</p>
            <input
              value={deleteConfirmText}
              onChange={e => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE"
              className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-200 focus:border-red-300 mb-4"
            />
            <div className="flex gap-3 justify-end">
              <button onClick={() => { setShowDeleteConfirm(false); setDeleteConfirmText(""); }}
                className="px-4 py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-all">
                Cancel
              </button>
              <button onClick={handleDeleteAccount} disabled={deleteConfirmText !== "DELETE" || deleteLoading}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-red-500 text-white text-sm font-semibold hover:bg-red-600 transition-all disabled:opacity-40">
                {deleteLoading
                  ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  : <><Trash2 className="w-4 h-4" /> Delete My Account</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
