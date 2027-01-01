import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Notifications from '../routes/Notifications';
import rootReducer from '../store/rootReducer';

const renderNotes = (ui) => {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: {
      auth: { user: { user_id: 4, handle: 'ada' }, isAuthenticated: true, isLoading: false },
    },
  });
  return render(<Provider store={store}>{ui}</Provider>);
};

jest.mock('../helpers/notificationHelpers', () => ({
  fetchNotifications: jest.fn(),
  markNotificationsRead: jest.fn().mockResolvedValue({}),
  notifyNotificationsChanged: jest.fn(),
}));

jest.mock('../helpers/friendHelpers', () => ({
  acceptFriend: jest.fn(),
  declineFriend: jest.fn(),
  notifyFriendsChanged: jest.fn(),
  FRIENDS_EVENT: 'ds:friends',
}));

const { fetchNotifications } = require('../helpers/notificationHelpers');

describe('Notifications', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('puts the subheader below the portraits so single and stacked rows align', async () => {
    fetchNotifications.mockResolvedValue({
      notifications: [
        {
          notification_id: 1,
          kind: 'like',
          score_id: 10,
          created_at: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
          read: true,
          others_count: 1,
          game: { name: 'Krillion', puzzle_number: 137 },
          actors: [
            { user_id: 8, handle: 'bea', display_name: 'Bea', portrait_url: null },
            { user_id: 9, handle: 'cee', display_name: 'Cee', portrait_url: null },
          ],
        },
        {
          notification_id: 2,
          kind: 'comment',
          score_id: 11,
          created_at: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
          read: true,
          game: { name: 'Wordle', puzzle_number: 1926 },
          actor: { user_id: 8, handle: 'bea', display_name: 'Bea', portrait_url: null },
        },
      ],
    });

    renderNotes(
      <MemoryRouter>
        <Notifications />
      </MemoryRouter>
    );

    const krillion = await screen.findByText('Krillion #137');
    const wordle = screen.getByText('Wordle #1926');
    expect(krillion.tagName).toBe('SPAN');
    expect(wordle.tagName).toBe('SPAN');

    const firstSub = krillion.closest('p');
    const secondSub = wordle.closest('p');
    expect(firstSub.parentElement.children[0].querySelectorAll('.portrait').length).toBe(2);
    expect(secondSub.parentElement.children[0].querySelectorAll('.portrait').length).toBe(1);
    expect(firstSub.compareDocumentPosition(firstSub.parentElement.children[0])
      & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(secondSub.compareDocumentPosition(secondSub.parentElement.children[0])
      & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  });

  test('shows a friend accept for the requester', async () => {
    fetchNotifications.mockResolvedValue({
      notifications: [
        {
          notification_id: 5,
          kind: 'friend_accept',
          friendship_id: 9,
          friendship_status: 'accepted',
          created_at: new Date().toISOString(),
          read: false,
          actor: { user_id: 8, handle: 'bea', display_name: 'Bea', portrait_url: null },
        },
      ],
    });

    renderNotes(
      <MemoryRouter>
        <Notifications />
      </MemoryRouter>
    );

    expect(await screen.findByText(/accepted your friend request/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Bea' })).toHaveAttribute('href', '/profile/bea');
  });

  test('highlights unread rows while marking the list read', async () => {
    const { markNotificationsRead, notifyNotificationsChanged } = require('../helpers/notificationHelpers');
    fetchNotifications.mockResolvedValue({
      notifications: [
        {
          notification_id: 3,
          kind: 'comment',
          score_id: 12,
          created_at: new Date().toISOString(),
          read: false,
          game: { name: 'Wordle', puzzle_number: 1927 },
          actor: { user_id: 8, handle: 'bea', display_name: 'Bea', portrait_url: null },
        },
        {
          notification_id: 4,
          kind: 'like',
          score_id: 13,
          created_at: new Date().toISOString(),
          read: true,
          others_count: 0,
          game: { name: 'Krillion', puzzle_number: 140 },
          actors: [{ user_id: 9, handle: 'cee', display_name: 'Cee', portrait_url: null }],
        },
      ],
    });

    renderNotes(
      <MemoryRouter>
        <Notifications />
      </MemoryRouter>
    );

    expect(await screen.findByLabelText('Unread')).toBeInTheDocument();
    expect(screen.getByText(/commented on your Wordle #1927/).closest('div.flex.flex-col')).toHaveClass('bg-inset');
    expect(screen.getByText(/liked your Krillion #140/).closest('div.flex.flex-col')).not.toHaveClass('bg-inset');
    expect(markNotificationsRead).toHaveBeenCalled();
    expect(notifyNotificationsChanged).toHaveBeenCalled();
  });

  test('opens admin from a game request', async () => {
    const user = userEvent.setup();
    fetchNotifications.mockResolvedValue({
      notifications: [
        {
          notification_id: 9,
          kind: 'game_request',
          created_at: new Date().toISOString(),
          read: true,
          actor: { user_id: 8, handle: 'bea', display_name: 'Bea', portrait_url: null },
        },
      ],
    });

    renderNotes(
      <MemoryRouter initialEntries={['/notifications']}>
        <Routes>
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/admin" element={<h1>Admin desk</h1>} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText(/requested a game/)).toBeInTheDocument();
    await user.click(screen.getByText(/requested a game/));
    expect(await screen.findByRole('heading', { name: 'Admin desk' })).toBeInTheDocument();
  });

  test('shows an admin reply and stays on Notifications', async () => {
    const user = userEvent.setup();
    fetchNotifications.mockResolvedValue({
      notifications: [
        {
          notification_id: 12,
          kind: 'bug_report_reply',
          body: 'Size It Up is fixed.',
          created_at: new Date().toISOString(),
          read: true,
          actor: { user_id: 1, handle: 'will', display_name: 'Will', portrait_url: null },
        },
      ],
    });

    renderNotes(
      <MemoryRouter initialEntries={['/notifications']}>
        <Routes>
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/admin" element={<h1>Admin desk</h1>} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText(/replied to your bug report/)).toBeInTheDocument();
    expect(screen.getByText('Size It Up is fixed.')).toBeInTheDocument();
    await user.click(screen.getByText(/replied to your bug report/));
    expect(screen.queryByRole('heading', { name: 'Admin desk' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Notifications' })).toBeInTheDocument();
  });

  test('opens a score Top Story on the post and a persistent Top Story on Home', async () => {
    const user = userEvent.setup();
    fetchNotifications.mockResolvedValue({
      notifications: [
        {
          notification_id: 20,
          kind: 'top_story',
          score_id: 44,
          body: 'Ada just broke their all-time Krillion record',
          created_at: new Date().toISOString(),
          read: true,
          game: { name: 'Krillion', puzzle_number: 140 },
        },
        {
          notification_id: 21,
          kind: 'top_story',
          body: 'Daily Score Update: December 31, 2026',
          created_at: new Date().toISOString(),
          read: true,
        },
      ],
    });

    renderNotes(
      <MemoryRouter initialEntries={['/notifications']}>
        <Routes>
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/post/:scoreId" element={<h1>Score post</h1>} />
          <Route path="/" element={<h1>Home desk</h1>} />
        </Routes>
      </MemoryRouter>
    );

    await user.click(await screen.findByText('Ada just broke their all-time Krillion record'));
    expect(await screen.findByRole('heading', { name: 'Score post' })).toBeInTheDocument();
  });

  test('opens a persistent Top Story on Home', async () => {
    const user = userEvent.setup();
    fetchNotifications.mockResolvedValue({
      notifications: [
        {
          notification_id: 21,
          kind: 'top_story',
          body: 'Daily Score Update: December 31, 2026',
          created_at: new Date().toISOString(),
          read: true,
        },
      ],
    });

    renderNotes(
      <MemoryRouter initialEntries={['/notifications']}>
        <Routes>
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/" element={<h1>Home desk</h1>} />
        </Routes>
      </MemoryRouter>
    );

    await user.click(await screen.findByText('Daily Score Update: December 31, 2026'));
    expect(await screen.findByRole('heading', { name: 'Home desk' })).toBeInTheDocument();
  });

  test('accepts a friend request before the server answers', async () => {
    const user = userEvent.setup();
    const { acceptFriend } = require('../helpers/friendHelpers');
    let release = () => {};
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    acceptFriend.mockImplementation(async () => {
      await gate;
      return { friendship_id: 9, status: 'accepted' };
    });
    fetchNotifications.mockResolvedValue({
      notifications: [
        {
          notification_id: 6,
          kind: 'friend_request',
          friendship_id: 9,
          friendship_status: 'pending',
          created_at: new Date().toISOString(),
          read: true,
          actor: { user_id: 8, handle: 'bea', display_name: 'Bea', portrait_url: null },
        },
      ],
    });
    renderNotes(
      <MemoryRouter>
        <Notifications />
      </MemoryRouter>
    );
    await user.click(await screen.findByRole('button', { name: 'Accept' }));
    expect(screen.getByText(/is a friend/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
    release();
  });
});
