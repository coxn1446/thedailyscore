jest.mock('../../server/db', () => {
  const query = jest.fn();
  return {
    isDbHealthy: jest.fn(() => true),
    query,
    withTransaction: jest.fn(async (fn) => fn({ query })),
  };
});

jest.mock('../../server/services/notificationService', () => ({
  notifyStaff: jest.fn().mockResolvedValue({ notified: 1 }),
  notifyReply: jest.fn().mockResolvedValue({ notified: 1 }),
}));

const { query } = require('../../server/db');
const developerSupportQueries = require('../../server/queries/developerSupportQueries');
const notificationService = require('../../server/services/notificationService');
const developerSupportService = require('../../server/services/developerSupportService');

describe('developer support service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('files a signed-in developer question and notifies admins', async () => {
    query.mockImplementation(async (sql) => {
      if (sql === developerSupportQueries.insertRequest) {
        return {
          rows: [{
            support_request_id: 3,
            user_id: 4,
            subject: 'Redirect URI',
            body: 'How do I register a redirect?',
            reply: null,
            replied_at: null,
            created_at: '2026-12-27T18:00:00.000Z',
          }],
        };
      }
      if (sql === developerSupportQueries.insertMessage) {
        return {
          rows: [{
            message_id: 1,
            support_request_id: 3,
            author_user_id: 4,
            body: 'How do I register a redirect?',
            created_at: '2026-12-27T18:00:00.000Z',
          }],
        };
      }
      if (sql === developerSupportQueries.listMessagesForRequests) {
        return {
          rows: [{
            message_id: 1,
            support_request_id: 3,
            author_user_id: 4,
            body: 'How do I register a redirect?',
            created_at: '2026-12-27T18:00:00.000Z',
            from_admin: false,
            handle: 'ada',
            display_name: 'Ada',
            portrait_url: null,
            is_admin: false,
          }],
        };
      }
      return { rows: [] };
    });
    const payload = await developerSupportService.file(4, { subject: 'Redirect URI', body: 'How do I register a redirect?' });
    expect(query).toHaveBeenCalledWith(developerSupportQueries.insertRequest, [4, 'Redirect URI', 'How do I register a redirect?']);
    expect(query).toHaveBeenCalledWith(developerSupportQueries.insertMessage, [3, 4, 'How do I register a redirect?', false]);
    expect(notificationService.notifyStaff).toHaveBeenCalledWith({ actorId: 4, kind: 'developer_support' });
    expect(payload.request.support_request_id).toBe(3);
    expect(payload.request.subject).toBe('Redirect URI');
    expect(payload.request.messages[0].body).toBe('How do I register a redirect?');
    expect(payload.request.messages[0].from_admin).toBe(false);
  });

  test('rejects an empty question', async () => {
    await expect(developerSupportService.file(4, { subject: 'Redirect URI', body: '  ' })).rejects.toMatchObject({ status: 400 });
  });

  test('rejects an empty subject', async () => {
    await expect(developerSupportService.file(4, { subject: '  ', body: 'How do I register a redirect?' })).rejects.toMatchObject({ status: 400 });
  });

  test('marks an admin desk reply even when that admin owns the conversation', async () => {
    query.mockImplementation(async (sql) => {
      if (sql === developerSupportQueries.findRequest) {
        return { rows: [{ support_request_id: 3, user_id: 1, body: 'Need a redirect example.' }] };
      }
      if (sql === developerSupportQueries.insertMessage) {
        return {
          rows: [{
            message_id: 4,
            support_request_id: 3,
            author_user_id: 1,
            body: 'Use the full callback URL.',
            from_admin: true,
            created_at: '2026-12-27T19:00:00.000Z',
          }],
        };
      }
      if (sql === developerSupportQueries.findAuthor) {
        return { rows: [{ user_id: 1, handle: 'will', display_name: 'Will', portrait_url: null, is_admin: true }] };
      }
      return { rows: [] };
    });
    const payload = await developerSupportService.addMessage(
      1,
      3,
      { body: 'Use the full callback URL.' },
      { asAdmin: true }
    );
    expect(query).toHaveBeenCalledWith(
      developerSupportQueries.insertMessage,
      [3, 1, 'Use the full callback URL.', true]
    );
    expect(payload.message.from_admin).toBe(true);
  });
});
