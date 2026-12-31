import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { fieldClass, inkButtonClass, labelClass } from '../components/Auth/AuthPageLayout';
import BackBar from '../components/Nav/BackBar';
import { fileGameRequest } from '../helpers/gameRequestHelpers';

const RequestGame = () => {
  const [gameName, setGameName] = useState('');
  const [note, setNote] = useState('');
  const [pending, setPending] = useState(false);
  const [filed, setFiled] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (pending) return;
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
    <section className="mx-auto w-full max-w-md">
      <BackBar fallback="/" className="mb-space-md" />
      <div data-testid="auth-panel" className="border border-primary bg-background p-space-lg py-space-xl">
        <h1 className="font-masthead text-headline-lg-mobile text-primary text-balance md:text-headline-lg">Request a game</h1>
        {filed ? (
          <p className="mt-space-lg font-sans text-body-md text-primary">Request filed.</p>
        ) : (
          <form onSubmit={submit} className="mt-space-lg space-y-space-md">
            <div>
              <label htmlFor="game-name" className={labelClass}>
                Game
              </label>
              <input
                id="game-name"
                value={gameName}
                onChange={(event) => setGameName(event.target.value)}
                className={fieldClass}
                required
              />
            </div>
            <div>
              <label htmlFor="game-note" className={labelClass}>
                Note
              </label>
              <textarea
                id="game-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={6}
                className={`${fieldClass} font-mono`}
              />
            </div>
            <button type="submit" disabled={pending} className={`${inkButtonClass} w-full`}>
              Submit
            </button>
          </form>
        )}
      </div>
    </section>
  );
};

export default RequestGame;
