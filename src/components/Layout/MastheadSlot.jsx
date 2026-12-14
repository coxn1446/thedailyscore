import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

const SlotContext = createContext({ node: null, setNode: () => {} });

export const MastheadSlotProvider = ({ children }) => {
  const [node, setNode] = useState(null);
  const value = useMemo(() => ({ node, setNode }), [node]);
  return <SlotContext.Provider value={value}>{children}</SlotContext.Provider>;
};

export const useMastheadSlot = () => useContext(SlotContext);

// On a phone the gear leaves the header and sits in this slot.
export const MastheadSlot = () => {
  const { setNode } = useContext(SlotContext);
  const ref = useCallback((element) => {
    setNode(element);
  }, [setNode]);

  return <div ref={ref} className="flex shrink-0 items-center lg:hidden" />;
};
