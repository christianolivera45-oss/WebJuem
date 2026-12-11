import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Global error shield for runtime errors in development sandbox
if (typeof window !== "undefined") {
  window.addEventListener('error', (event) => {
    const isScriptError = 
      !event || 
      event.message === "Script error." || 
      event.message?.toLowerCase().includes("script error") || 
      !event.filename;

    if (isScriptError) {
      // Gracefully silent because cross-origin tracking block or iframe sandbox limits
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    }
  }, true);

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason;
    const isScriptError = 
      reason && 
      (reason.message === "Script error." || 
       reason.message?.toLowerCase().includes("script error"));

    if (isScriptError) {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    }
  }, true);

  // Guard DOM reconciliation against browser extensions (e.g. Google Translate <font> wrappers)
  // that reparent text nodes and would otherwise trigger React NotFoundError on removeChild/insertBefore.
  if (typeof Node === "function" && Node.prototype) {
    const originalRemoveChild = Node.prototype.removeChild;
    Node.prototype.removeChild = function <T extends Node>(child: T): T {
      if (child && child.parentNode !== this) {
        if (child.parentNode && this.contains(child)) {
          const actualParent = child.parentNode;
          const removed = originalRemoveChild.call(actualParent, child) as T;
          let curr: Node | null = actualParent;
          while (curr && curr !== this && curr.nodeName === "FONT" && curr.childNodes.length === 0) {
            const p = curr.parentNode;
            if (p) originalRemoveChild.call(p, curr);
            curr = p;
          }
          return removed;
        }
        return child;
      }
      return originalRemoveChild.call(this, child) as T;
    };

    const originalInsertBefore = Node.prototype.insertBefore;
    Node.prototype.insertBefore = function <T extends Node>(newNode: T, referenceNode: Node | null): T {
      if (referenceNode && referenceNode.parentNode !== this) {
        if (this.contains(referenceNode)) {
          let topWrapper: Node = referenceNode;
          while (topWrapper.parentNode && topWrapper.parentNode !== this) {
            topWrapper = topWrapper.parentNode;
          }
          return originalInsertBefore.call(this, newNode, topWrapper) as T;
        }
        return originalInsertBefore.call(this, newNode, null) as T;
      }
      return originalInsertBefore.call(this, newNode, referenceNode) as T;
    };
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
