import React, { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { fieldClass, inkButtonClass, labelClass, ruleButtonClass } from '../Auth/AuthPageLayout';
import { CloseMark } from '../Brand/Marks';
import UploadMeter from '../Loading/UploadMeter';
import { updateProfile, uploadPortrait } from '../../helpers/profileHelpers';
import { portraitInitial } from '../../helpers/portrait';
import { selectUser, setUser } from '../../store/auth.reducer';

const EditProfileModal = ({ open, onClose }) => {
  const dispatch = useDispatch();
  const user = useSelector(selectUser);
  const [displayName, setDisplayName] = useState(user?.display_name || '');
  const [handle, setHandle] = useState(user?.handle || '');
  const [email, setEmail] = useState(user?.email || '');
  const [portraitUrl, setPortraitUrl] = useState(user?.portrait_url || '');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(null);
  const portraitGeneration = useRef(0);

  useEffect(() => {
    if (!open) return;
    setDisplayName(user?.display_name || '');
    setHandle(user?.handle || '');
    setEmail(user?.email || '');
    setPortraitUrl(user?.portrait_url || '');
    setUploadProgress(null);
  }, [open, user]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const initial = portraitInitial(displayName || handle || 'R');

  const handlePortrait = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Portrait must be an image');
      return;
    }
    const generation = portraitGeneration.current + 1;
    portraitGeneration.current = generation;
    setUploading(true);
    setUploadProgress(0);
    try {
      const url = await uploadPortrait(file, setUploadProgress);
      if (!url) throw new Error('Could not upload portrait');
      const data = await updateProfile({
        display_name: displayName,
        handle,
        email,
        portrait_url: url,
      });
      if (portraitGeneration.current !== generation) return;
      const next = data.user;
      setPortraitUrl(next?.portrait_url || url);
      if (next) dispatch(setUser(next));
      toast.success('Saved');
    } catch (err) {
      if (portraitGeneration.current === generation) {
        toast.error(err.message || 'Could not upload portrait');
      }
    } finally {
      if (portraitGeneration.current === generation) {
        setUploading(false);
        setUploadProgress(null);
      }
    }
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (saving || uploading) return;
    setSaving(true);
    try {
      const data = await updateProfile({
        display_name: displayName,
        handle,
        email,
        portrait_url: portraitUrl || null,
      });
      const next = data.user;
      setDisplayName(next.display_name || '');
      setHandle(next.handle || '');
      setEmail(next.email || '');
      setPortraitUrl(next.portrait_url || '');
      dispatch(setUser(next));
      toast.success('Saved');
      onClose();
    } catch (err) {
      toast.error(err.message || 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  const dirty = displayName !== (user?.display_name || '')
    || handle !== (user?.handle || '')
    || email !== (user?.email || '')
    || (portraitUrl || '') !== (user?.portrait_url || '');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-inset px-margin" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-profile-title"
        className="max-h-[85dvh] w-full max-w-md overflow-y-auto border border-primary bg-background p-space-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-space-md">
          <h2 id="edit-profile-title" className="font-masthead text-headline-md text-primary">Edit Profile</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="text-primary">
            <CloseMark />
          </button>
        </div>
        <form onSubmit={handleSave} className="mt-space-lg space-y-space-md">
          <div className="flex flex-col items-center gap-space-sm">
            {portraitUrl ? (
              <img src={portraitUrl} alt="" className="portrait h-16 w-16 border border-primary object-cover" />
            ) : (
              <div
                aria-hidden="true"
                className="portrait flex h-16 w-16 items-center justify-center border border-primary bg-background font-masthead text-headline-md text-primary"
              >
                {initial}
              </div>
            )}
            <label htmlFor="edit-portrait" className={`${ruleButtonClass} cursor-pointer`}>
              Choose file
            </label>
            <input
              id="edit-portrait"
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                handlePortrait(file);
              }}
            />
          </div>
          {uploadProgress !== null ? <UploadMeter value={uploadProgress} /> : null}
          <div>
            <label htmlFor="edit-display-name" className={labelClass}>
              Display name
            </label>
            <input
              id="edit-display-name"
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              className={fieldClass}
              required
            />
          </div>
          <div>
            <label htmlFor="edit-handle" className={labelClass}>
              Handle
            </label>
            <input
              id="edit-handle"
              value={handle}
              onChange={(event) => setHandle(event.target.value)}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className={fieldClass}
              required
            />
          </div>
          <div>
            <label htmlFor="edit-email" className={labelClass}>
              Email
            </label>
            <input
              id="edit-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoCapitalize="off"
              className={fieldClass}
              required
            />
          </div>
          {dirty ? (
            <button type="submit" disabled={saving || uploading} className={inkButtonClass}>
              Save
            </button>
          ) : null}
        </form>
      </div>
    </div>
  );
};

export default EditProfileModal;
