import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import NewsDesk from '../components/Home/NewsDesk';
import rootReducer from '../store/rootReducer';
import { visitClear } from '../utils/visitCache';

const edition = {
  scope: 'everyone',
  today: '2026-12-29',
  top: {
    id: '11:personal_best',
    kind: 'personal_best',
    headline: 'Ada just broke their all-time Krillion record',
    score_id: 11,
    created_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    game: { slug: 'krillion', name: 'Krillion' },
  },
  stories: [
    {
      id: '12:week_best',
      kind: 'week_best',
      headline: 'Bea just submitted their best Eraly for the week',
      score_id: 12,
      game: { slug: 'eraly', name: 'Eraly' },
    },
    {
      id: '13:streak_7',
      kind: 'streak_7',
      headline: 'Cam played Map Tap 7 days in a row',
      score_id: 13,
      game: { slug: 'map-tap', name: 'Map Tap' },
    },
    {
      id: '14:day_games_silver',
      kind: 'day_games_silver',
      headline: 'Dee filed 5 games today',
      score_id: 14,
      game: null,
    },
  ],
};

const renderNews = (scope = 'global') => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: { auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false } },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        <NewsDesk scope={scope} />
      </MemoryRouter>
    </Provider>
  );
};

describe('NewsDesk', () => {
  beforeEach(() => {
    visitClear();
    global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => edition }));
  });

  test('shows the top story and a smaller carousel of regular stories', async () => {
    renderNews();
    expect(await screen.findByTestId('news-top')).toHaveTextContent('Ada just broke their all-time Krillion record');
    expect(screen.getByTestId('news-top').parentElement).toHaveClass('border-game-krillion', 'border');
    expect(screen.getByTestId('news-top').parentElement).not.toHaveClass('border-4');
    expect(screen.queryByRole('heading', { name: 'News' })).not.toBeInTheDocument();
    expect(screen.getByTestId('news-top').querySelector('img')).toHaveClass('h-16', 'w-16');
    expect(screen.getByTestId('news-carousel').firstElementChild).toHaveClass('h-48');
    expect(screen.getByTestId('news-carousel')).toHaveClass('overflow-x-auto', 'overflow-y-hidden');
    expect(screen.getByTestId('news-carousel')).not.toHaveClass('touch-pan-x');
    expect(screen.queryByText('Krillion')).not.toBeInTheDocument();
    expect(screen.getByTestId('news-carousel')).toBeInTheDocument();
    expect(screen.getByTestId('news-top')).toHaveAttribute('data-track', 'News story');
    expect(screen.getByRole('link', { name: /Bea just submitted their best Eraly for the week/ })).toHaveAttribute('data-track', 'News story');
    expect(screen.getByText('Bea just submitted their best Eraly for the week')).toBeInTheDocument();
    expect(screen.getByText('Cam played Map Tap 7 days in a row')).toBeInTheDocument();
    expect(screen.getByText('Dee filed 5 games today')).toBeInTheDocument();
    expect(screen.getByText('The Daily Score')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Dee filed 5 games today/ }).parentElement).toHaveClass('border-primary', 'border');
    expect(screen.getByRole('link', { name: /Dee filed 5 games today/ }).parentElement).not.toHaveClass('border-4');
    expect(screen.getByTestId('news-carousel').querySelectorAll('img').length).toBe(3);
    expect(screen.getByRole('link', { name: /Ada just broke their all-time Krillion record/ })).toHaveAttribute('href', '/post/11');
    expect(screen.getAllByRole('button', { name: /Like/ }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /Comment/ }).length).toBeGreaterThan(0);
    expect(screen.getByTestId('news-top').parentElement.querySelector('button[aria-label^="Like"]')).toHaveClass('text-secondary');
    expect(screen.getByTestId('news-top').parentElement.querySelector('svg')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Like/ })[0].querySelector('svg')).toHaveClass('h-6', 'w-6');
  });

  test('marks a top story filed in the last hour as breaking news', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        ...edition,
        top: { ...edition.top, created_at: new Date(Date.now() - 15 * 60 * 1000).toISOString() },
      }),
    }));
    renderNews();
    expect(await screen.findByText('BREAKING NEWS!')).toBeInTheDocument();
  });

  test('leaves breaking news off a top story older than an hour', async () => {
    renderNews();
    expect(await screen.findByTestId('news-top')).toBeInTheDocument();
    expect(screen.queryByText('BREAKING NEWS!')).not.toBeInTheDocument();
  });

  test('shows a quiet empty state when nothing notable happened', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ scope: 'everyone', top: null, stories: [] }),
    }));
    renderNews();
    expect(await screen.findByText('No news today.')).toBeInTheDocument();
    expect(screen.queryByTestId('news-top')).not.toBeInTheDocument();
  });

  test('asks for friends news when Home is on Friends', async () => {
    renderNews('friends');
    await waitFor(() => {
      expect(global.fetch.mock.calls.some((call) => String(call[0]).includes('/api/news') && String(call[0]).includes('scope=friends'))).toBe(true);
    });
  });

  test('opens a new game on the board and a TikTok on the video', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        scope: 'everyone',
        top: null,
        stories: [
          {
            id: 'game:closest-to-the-pin',
            kind: 'new_game',
            headline: 'Closest To The Pin is on The Daily Score',
            href: '/board?game=closest-to-the-pin',
            game: { slug: 'closest-to-the-pin', name: 'Closest To The Pin' },
          },
          {
            id: 'tiktok:1',
            kind: 'tiktok',
            headline: 'Today on the desk',
            href: 'https://www.tiktok.com/@thedailyscore.site/video/1',
            created_at: '2026-12-30T16:00:00.000Z',
            game: null,
          },
        ],
      }),
    }));
    renderNews();
    expect(await screen.findByRole('link', { name: /Closest To The Pin is on The Daily Score/ })).toHaveAttribute(
      'href',
      '/board?game=closest-to-the-pin'
    );
    expect(screen.getByText('New Game Added!')).toHaveClass('text-secondary');
    expect(screen.queryByText('Closest To The Pin')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Today on the desk/ })).toHaveAttribute(
      'href',
      'https://www.tiktok.com/@thedailyscore.site/video/1'
    );
    expect(screen.getByRole('link', { name: /Today on the desk/ })).toHaveAttribute('target', '_blank');
    const tiktokCard = screen.getByRole('link', { name: /Today on the desk/ });
    expect(tiktokCard.querySelector('svg')).toBeInTheDocument();
    expect(tiktokCard.querySelector('img')).not.toBeInTheDocument();
    expect(screen.getByText('Dec 30, 2026')).toBeInTheDocument();
    expect(tiktokCard.parentElement.querySelector('a[aria-label^="Comment"]')).toHaveAttribute(
      'href',
      '/news/tiktok%3A1'
    );
  });

  test('shows Setting type while news is loading', async () => {
    let release = () => {};
    global.fetch = jest.fn(() => new Promise((resolve) => {
      release = () => resolve({ ok: true, status: 200, json: async () => edition });
    }));
    renderNews();
    expect(screen.getByText('Setting type…')).toBeInTheDocument();
    release();
    expect(await screen.findByTestId('news-top')).toBeInTheDocument();
  });

  test('opens a Daily Score Update on its story page', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        scope: 'everyone',
        top: null,
        stories: [
          {
            id: 'update:1',
            kind: 'product_update',
            headline: 'Daily Score Update: December 31, 2026',
            href: '/news/update%3A1',
            game: null,
          },
        ],
      }),
    }));
    renderNews();
    expect(await screen.findByRole('link', { name: /Daily Score Update: December 31, 2026/ })).toHaveAttribute(
      'href',
      '/news/update%3A1'
    );
  });
});
