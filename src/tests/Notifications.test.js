import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Notifications from '../routes/Notifications';

jest.mock('../helpers/notificationHelpers', () => ({
  fetchNotifications: jest.fn(),
  markNotificationsRead: jest.fn().mockResolvedValue({}),
  notifyNotificationsChanged: jest.fn(),
}));

jest.mock('../helpers/friendHelpers', () => ({
  acceptFriend: jest.fn(),
  declineFriend: jest.fn(),
  notifyFriendsChanged: jest.fn(),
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

    render(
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
});
