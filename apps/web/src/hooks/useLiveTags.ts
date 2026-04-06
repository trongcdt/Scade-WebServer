import { useEffect, useState, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { TagValue } from '@scada/shared-types';

interface TagChangesMessage {
  plcId: string;
  timestamp: string;
  changes: TagValue[];
}

export function useLiveTags(plcIds: string[], tags: string[]) {
  const [values, setValues] = useState<Record<string, TagValue>>({});
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    const wsUrl = process.env.NEXT_PUBLIC_GATEWAY_WS_URL || 'http://localhost:8080';
    const socket = io(wsUrl);
    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('Connected to SCADA Gateway');
      socket.emit('subscribe', { plcIds, tags });
    });

    socket.on('tag_changes', (msg: TagChangesMessage) => {
      setValues((prev) => {
        const next = { ...prev };
        msg.changes.forEach((item: TagValue) => {
          next[item.tag] = item;
        });
        return next;
      });
    });

    socket.on('disconnect', () => {
      console.log('Disconnected from SCADA Gateway');
    });

    return () => {
      socket.disconnect();
    };
  }, [JSON.stringify(plcIds), JSON.stringify(tags)]);

  const writeTag = (plcId: string, tag: string, value: any) => {
    if (socketRef.current) {
      socketRef.current.emit('write_tag', { plcId, tag, value });
    }
  };

  return { values, writeTag };
}
