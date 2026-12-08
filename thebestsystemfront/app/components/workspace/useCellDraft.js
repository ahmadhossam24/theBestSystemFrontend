"use client";
import {useEffect,useRef,useState} from 'react';
// Local input draft only. Persistence and errors belong to the command controller.
export function useCellDraft(value,onSave) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");
  const inputRef = useRef(null);

  useEffect(() => setDraft(value ?? ""), [value]);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      if (inputRef.current.select) inputRef.current.select();
    }
  }, [editing]);

  const commit = () => {
    setEditing(false);
    if (draft !== value) onSave(draft);
  };

  const cancel = () => {
    setDraft(value ?? "");
    setEditing(false);
  };

  return {editing,setEditing,draft,setDraft,inputRef,commit,cancel};
}
