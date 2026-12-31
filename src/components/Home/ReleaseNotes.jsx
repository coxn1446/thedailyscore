import React, { useCallback, useMemo, useState } from 'react';
import { createEditor, Editor, Element as SlateElement, Transforms } from 'slate';
import { withHistory } from 'slate-history';
import { Editable, Slate, useSlate, withReact } from 'slate-react';
import { parseReleaseNotes } from '../../helpers/releaseNotesHelpers';

const LIST_TYPES = ['bulleted-list'];

const isListType = (format) => LIST_TYPES.includes(format);

const MarkLeaf = ({ attributes, children, leaf }) => (
  <span
    {...attributes}
    className={[
      leaf.bold ? 'font-bold' : '',
      leaf.italic ? 'italic' : '',
      leaf.underline ? 'underline' : '',
    ].filter(Boolean).join(' ')}
  >
    {children}
  </span>
);

const NoteElement = ({ attributes, children, element }) => {
  switch (element.type) {
    case 'heading':
      return <h3 {...attributes} className="mt-space-md font-masthead text-headline-md text-primary">{children}</h3>;
    case 'bulleted-list':
      return <ul {...attributes} className="mt-space-md list-disc space-y-space-xs pl-space-lg">{children}</ul>;
    case 'list-item':
      return <li {...attributes}>{children}</li>;
    default:
      return <p {...attributes} className="mt-space-sm">{children}</p>;
  }
};

const ReadNode = ({ node }) => {
  if (typeof node.text === 'string') {
    return (
      <span className={[
        node.bold ? 'font-bold' : '',
        node.italic ? 'italic' : '',
        node.underline ? 'underline' : '',
      ].filter(Boolean).join(' ')}
      >
        {node.text}
      </span>
    );
  }
  const children = (node.children || []).map((child, index) => (
    <ReadNode key={`${node.type || 'text'}-${index}`} node={child} />
  ));
  switch (node.type) {
    case 'heading':
      return <h3 className="mt-space-md font-masthead text-headline-md text-primary">{children}</h3>;
    case 'bulleted-list':
      return <ul className="mt-space-md list-disc space-y-space-xs pl-space-lg">{children}</ul>;
    case 'list-item':
      return <li>{children}</li>;
    default:
      return <p className="mt-space-sm">{children}</p>;
  }
};

export const ReleaseNotesView = ({ body }) => (
  <div className="font-sans text-body-md text-primary">
    {parseReleaseNotes(body).map((node, index) => (
      <ReadNode key={`${node.type}-${index}`} node={node} />
    ))}
  </div>
);

const isMarkActive = (editor, format) => {
  const marks = Editor.marks(editor);
  return marks ? marks[format] === true : false;
};

const isBlockActive = (editor, format) => {
  const { selection } = editor;
  if (!selection) return false;
  const [match] = Array.from(Editor.nodes(editor, {
    at: Editor.unhangRange(editor, selection),
    match: (n) => SlateElement.isElement(n) && n.type === format,
  }));
  return Boolean(match);
};

const toggleMark = (editor, format) => {
  if (isMarkActive(editor, format)) Editor.removeMark(editor, format);
  else Editor.addMark(editor, format, true);
};

const toggleBlock = (editor, format) => {
  const isActive = isBlockActive(editor, format);
  const isList = isListType(format);
  Transforms.unwrapNodes(editor, {
    match: (n) => SlateElement.isElement(n) && isListType(n.type),
    split: true,
  });
  Transforms.setNodes(editor, {
    type: isActive ? 'paragraph' : isList ? 'list-item' : format,
  });
  if (!isActive && isList) {
    Transforms.wrapNodes(editor, { type: format, children: [] });
  }
};

const ToolButton = ({ label, active, onToggle }) => (
  <button
    type="button"
    aria-label={label}
    aria-pressed={active}
    onMouseDown={(event) => event.preventDefault()}
    onClick={onToggle}
    className={`px-space-sm py-space-xs font-sans text-caption font-bold uppercase tracking-kicker ${
      active ? 'bg-primary text-on-primary' : 'text-primary hover:text-secondary'
    }`}
  >
    {label}
  </button>
);

const NotesToolbar = () => {
  const editor = useSlate();
  return (
    <div className="flex flex-wrap gap-space-xs border border-b-0 border-border-strong px-space-xs py-space-xs">
      <ToolButton label="Header" active={isBlockActive(editor, 'heading')} onToggle={() => toggleBlock(editor, 'heading')} />
      <ToolButton label="List" active={isBlockActive(editor, 'bulleted-list')} onToggle={() => toggleBlock(editor, 'bulleted-list')} />
      <ToolButton label="Bold" active={isMarkActive(editor, 'bold')} onToggle={() => toggleMark(editor, 'bold')} />
      <ToolButton label="Italic" active={isMarkActive(editor, 'italic')} onToggle={() => toggleMark(editor, 'italic')} />
      <ToolButton label="Underline" active={isMarkActive(editor, 'underline')} onToggle={() => toggleMark(editor, 'underline')} />
    </div>
  );
};

export const ReleaseNotesEditor = ({ initialValue, onChange }) => {
  const editor = useMemo(() => withHistory(withReact(createEditor())), []);
  const [value] = useState(initialValue);
  const renderElement = useCallback((props) => <NoteElement {...props} />, []);
  const renderLeaf = useCallback((props) => <MarkLeaf {...props} />, []);

  return (
    <Slate
      editor={editor}
      initialValue={value}
      onValueChange={onChange}
    >
      <NotesToolbar />
      <Editable
        aria-label="Release Notes"
        renderElement={renderElement}
        renderLeaf={renderLeaf}
        className="min-h-32 border border-border-strong bg-background px-space-sm py-space-sm text-base text-primary outline-none"
        onKeyDown={(event) => {
          if (!(event.metaKey || event.ctrlKey)) return;
          const mark = { b: 'bold', i: 'italic', u: 'underline' }[event.key.toLowerCase()];
          if (!mark) return;
          event.preventDefault();
          toggleMark(editor, mark);
        }}
      />
    </Slate>
  );
};
