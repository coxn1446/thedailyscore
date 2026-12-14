import { reportBug } from '../helpers/bugHelpers';
import { sendBeacon } from '../helpers/beacon';
import { apiJson } from '../helpers/sessionClient';

jest.mock('../helpers/beacon', () => ({
  sendBeacon: jest.fn(),
}));

jest.mock('../helpers/sessionClient', () => ({
  apiJson: jest.fn(),
}));

describe('bugHelpers', () => {
  beforeEach(() => {
    sendBeacon.mockClear();
    apiJson.mockReset();
  });

  test('a filed bug is a click on Bug Submission', async () => {
    apiJson.mockResolvedValue({ id: 4 });
    await expect(reportBug('The paste failed', 'Wordle')).resolves.toEqual({ id: 4 });
    expect(apiJson).toHaveBeenCalledWith('/api/bugs', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ message: 'The paste failed', detail: 'Wordle' }),
    }));
    expect(sendBeacon).toHaveBeenCalledWith({ event: 'element_click', element: 'Bug Submission' });
  });

  test('a failed report does not record a click', async () => {
    apiJson.mockRejectedValue(new Error('down'));
    await expect(reportBug('The paste failed')).rejects.toThrow('down');
    expect(sendBeacon).not.toHaveBeenCalled();
  });
});
