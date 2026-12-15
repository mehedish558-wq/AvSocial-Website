import React, { createContext, useContext, useState } from 'react';

interface RightRailPanelContextValue {
  panelContent: React.ReactNode | null;
  setPanelContent: React.Dispatch<React.SetStateAction<React.ReactNode | null>>;
}

const RightRailPanelContext = createContext<RightRailPanelContextValue | undefined>(undefined);

export const RightRailPanelProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [panelContent, setPanelContent] = useState<React.ReactNode | null>(null);

  return (
    <RightRailPanelContext.Provider value={{ panelContent, setPanelContent }}>
      {children}
    </RightRailPanelContext.Provider>
  );
};

export function useRightRailPanel(): RightRailPanelContextValue {
  const ctx = useContext(RightRailPanelContext);
  if (!ctx) {
    throw new Error('useRightRailPanel must be used inside RightRailPanelProvider');
  }
  return ctx;
}
