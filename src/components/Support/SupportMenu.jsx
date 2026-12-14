import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { fieldClass, inkButtonClass, labelClass, ruleButtonClass } from '../Auth/AuthPageLayout';
import { CloseMark } from '../Brand/Marks';
import { KeyboardClearance } from '../Keyboard/KeyboardClearance';
import { fileFeatureRequest } from '../../helpers/featureRequestHelpers';
import { fileGameRequest } from '../../helpers/gameRequestHelpers';
import { notifyLoginRequired } from '../../helpers/loginRequired';
import HowToPlay from './HowToPlay';

const RequestForm = ({
  title,
  fieldId,
  fieldLabel,
  noteId,
  value,
  note,
  maxLength,
  pending,
  onValue,
  onNote,
  onSubmit,
  onBack,
}) => (
  <KeyboardClearance>
    <form onSubmit={onSubmit} className="mt-space-lg space-y-space-md">
      <div>
        <label htmlFor={fieldId} className={labelClass}>{fieldLabel}</label>
        <textarea
          id={fieldId}
          value={value}
          onChange={(event) => onValue(event.target.value)}
          rows={4}
          required
          maxLength={maxLength}
          className={`${fieldClass} font-mono`}
        />
      </div>
      {noteId ? (
        <div>
          <label htmlFor={noteId} className={labelClass}>Note</label>
          <textarea
            id={noteId}
            value={note}
            onChange={(event) => onNote(event.target.value)}
            rows={4}
            maxLength={2000}
            className={`${fieldClass} font-mono`}
          />
        </div>
      ) : null}
      <div className="flex flex-col items-center gap-space-sm">
        <button type="submit" data-track="Support · Submit" disabled={pending} className={`${inkButtonClass} w-56 justify-center text-center`}>
          Submit
        </button>
        <button type="button" data-track="Support · Back" onClick={onBack} className={`${ruleButtonClass} w-56 justify-center text-center`}>
          {title}
        </button>
      </div>
    </form>
  </KeyboardClearance>
);

const HowToPlayDialog = ({ onClose }) => (
  <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-inset px-margin py-space-xl" onClick={onClose}>
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="how-to-play-title"
      className="my-auto w-full max-w-md border border-primary bg-background p-space-lg"
      onClick={(event) => event.stopPropagation()}
    >
      <div className="flex items-start justify-between gap-space-md">
        <h2 id="how-to-play-title" className="font-masthead text-headline-md text-primary">How to Play</h2>
        <button type="button" aria-label="Close" data-track="How to Play · Close" onClick={onClose} className="text-primary">
          <CloseMark />
        </button>
      </div>
      <HowToPlay />
    </div>
  </div>
);

const SupportDialog = ({ signedIn, onClose, panel = 'home' }) => {
  const [view, setView] = useState(panel === 'feature' || panel === 'game' ? panel : 'home');
  const [howTo, setHowTo] = useState(panel === 'how');
  const [feature, setFeature] = useState('');
  const [gameName, setGameName] = useState('');
  const [note, setNote] = useState('');
  const [pending, setPending] = useState(false);
  const [filed, setFiled] = useState(false);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      if (howTo) {
        setHowTo(false);
        if (panel === 'how') onClose();
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [howTo, onClose, panel]);

  const openFeature = () => {
    if (!signedIn) {
      notifyLoginRequired('feature_request');
      return;
    }
    setView('feature');
  };

  const openGame = () => {
    if (!signedIn) {
      notifyLoginRequired('game_request');
      return;
    }
    setView('game');
  };

  const fileFeature = async (event) => {
    event.preventDefault();
    if (pending || !signedIn) return;
    setPending(true);
    try {
      await fileFeatureRequest({ feature });
      setFiled(true);
      toast.success('Request filed');
    } catch (err) {
      toast.error(err.message || 'Could not file the request');
    } finally {
      setPending(false);
    }
  };

  const fileGame = async (event) => {
    event.preventDefault();
    if (pending || !signedIn) return;
    setPending(true);
    try {
      await fileGameRequest({ gameName, note });
      setFiled(true);
      toast.success('Request filed');
    } catch (err) {
      toast.error(err.message || 'Could not file the request');
    } finally {
      setPending(false);
    }
  };

  return (
    <>
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-inset px-margin py-space-xl" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="support-title"
        className="my-auto w-full max-w-md border border-primary bg-background p-space-lg"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-space-md">
          <h2 id="support-title" className="font-masthead text-headline-md text-primary">Support</h2>
          <button type="button" aria-label="Close" data-track="Support · Close" onClick={onClose} className="text-primary">
            <CloseMark />
          </button>
        </div>
        {filed ? (
          <p className="mt-space-lg font-sans text-body-md text-primary">Request filed.</p>
        ) : null}
        {!filed && view === 'home' ? (
          <div className="mt-space-lg flex flex-col items-center gap-space-sm">
            <button type="button" data-track="Support · How to Play" onClick={() => setHowTo(true)} className={`${ruleButtonClass} w-56 justify-center text-center`}>
              How to Play
            </button>
            <button type="button" data-track="Support · Request a Feature" onClick={openFeature} className={`${ruleButtonClass} w-56 justify-center text-center`}>
              Request A Feature
            </button>
            <button type="button" data-track="Support · Request a Game" onClick={openGame} className={`${ruleButtonClass} w-56 justify-center text-center`}>
              Request A Game
            </button>
          </div>
        ) : null}
        {!filed && view === 'feature' ? (
          <RequestForm
            title="Back"
            fieldId="feature-request"
            fieldLabel="Feature"
            maxLength={500}
            value={feature}
            pending={pending}
            onValue={setFeature}
            onSubmit={fileFeature}
            onBack={() => (panel === 'home' ? setView('home') : onClose())}
          />
        ) : null}
        {!filed && view === 'game' ? (
          <RequestForm
            title="Back"
            fieldId="support-game-name"
            fieldLabel="Game"
            maxLength={80}
            noteId="support-game-note"
            value={gameName}
            note={note}
            pending={pending}
            onValue={setGameName}
            onNote={setNote}
            onSubmit={fileGame}
            onBack={() => (panel === 'home' ? setView('home') : onClose())}
          />
        ) : null}
      </div>
    </div>
    {howTo ? (
      <HowToPlayDialog onClose={() => {
        setHowTo(false);
        if (panel === 'how') onClose();
      }}
      />
    ) : null}
    </>
  );
};

const SupportMenu = ({ open, signedIn, onClose, panel = 'home' }) => {
  if (!open) return null;
  if (panel === 'how') return <HowToPlayDialog onClose={onClose} />;
  return <SupportDialog signedIn={signedIn} onClose={onClose} panel={panel} />;
};

export default SupportMenu;
