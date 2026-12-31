import React from 'react';
import { render, screen } from '@testing-library/react';
import { ReleaseNotesEditor, ReleaseNotesView } from '../components/Home/ReleaseNotes';
import { parseReleaseNotes } from '../helpers/releaseNotesHelpers';

describe('ReleaseNotes', () => {
  test('renders headers, lists, and marks', () => {
    render(
      <ReleaseNotesView
        body={JSON.stringify([
          { type: 'heading', children: [{ text: 'On the desk' }] },
          {
            type: 'bulleted-list',
            children: [
              {
                type: 'list-item',
                children: [{ text: 'CineNerdle', bold: true, italic: true, underline: true }],
              },
            ],
          },
        ])}
      />
    );
    expect(screen.getByRole('heading', { name: 'On the desk' })).toBeInTheDocument();
    expect(screen.getByRole('list')).toHaveTextContent('CineNerdle');
    expect(screen.getByText('CineNerdle')).toHaveClass('font-bold', 'italic', 'underline');
  });

  test('shows the formatting toolbar', () => {
    render(
      <ReleaseNotesEditor
        initialValue={parseReleaseNotes('Ship CineNerdle')}
        onChange={() => {}}
      />
    );
    expect(screen.getByRole('button', { name: 'Header' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'List' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bold' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Italic' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Underline' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Release Notes' })).toBeInTheDocument();
  });
});
