"use client";

import React from 'react';
import { useLiveTags } from '../hooks/useLiveTags';
import { Activity, Thermometer, Droplets, Power, ShieldAlert, Cpu } from 'lucide-react';
import { TagValue } from '@scada/shared-types';

const TagCard = ({ tag, title, icon: Icon, unit }: { tag?: TagValue, title: string, icon: any, unit?: string }) => {
  const value = tag?.value ?? '--';
  const statusColor = tag?.quality === 'GOOD' ? 'text-accent-green' : 'text-accent-yellow';

  return (
    <div className="glass-card p-6 flex flex-col gap-4">
      <div className="flex justify-between items-start">
        <div className="p-3 bg-white/10 rounded-xl">
          <Icon className="w-6 h-6 text-primary" />
        </div>
        <div className={`status-dot ${tag?.quality === 'GOOD' ? 'bg-accent-green' : 'bg-accent-yellow'}`} />
      </div>
      <div>
        <p className="text-sm text-white/60 font-medium">{title}</p>
        <div className="flex items-baseline gap-2 mt-1">
          <span className="text-3xl font-bold tracking-tight">{typeof value === 'number' ? value.toFixed(2) : String(value)}</span>
          {unit && <span className="text-lg text-white/40 font-medium">{unit}</span>}
        </div>
      </div>
    </div>
  );
};

export default function Dashboard() {
  const plcIds = ['plc_boiler_01'];
  const tags = ['boiler.temperature', 'boiler.pressure', 'boiler.running'];
  const { values: liveValues, writeTag } = useLiveTags(plcIds, tags);
  const [now, setNow] = React.useState('');

  React.useEffect(() => {
    setNow(new Date().toLocaleTimeString());
    const t = setInterval(() => setNow(new Date().toLocaleTimeString()), 1000);
    return () => clearInterval(t);
  }, []);

  const toggleMotor = () => {
    const current = liveValues['boiler.running']?.value;
    writeTag('plc_boiler_01', 'boiler.running', !current);
  };

  return (
    <main className="min-h-screen p-8 bg-gradient-to-br from-[#0a0a0a] to-[#121212]">
      {/* Header */}
      <header className="flex justify-between items-center mb-10">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">SCADA Overview</h1>
          <p className="text-white/40 mt-1">Global Manufacturing Plant #1</p>
        </div>
        <div className="flex gap-4">
          <div className="glass-card px-4 py-2 flex items-center gap-3">
            <div className="w-2 h-2 bg-accent-green rounded-full animate-pulse" />
            <span className="text-sm font-medium">Gateway: Active</span>
          </div>
          <div className="glass-card px-4 py-2 flex items-center gap-3">
            <div className="w-2 h-2 bg-primary rounded-full" />
            <span className="text-sm font-medium">{now}</span>
          </div>
        </div>
      </header>

      {/* Stats Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
        <TagCard 
          tag={liveValues['boiler.temperature']} 
          title="Boiler Temperature" 
          icon={Thermometer} 
          unit="°C" 
        />
        <TagCard 
          tag={liveValues['boiler.pressure']} 
          title="Pressure" 
          icon={Activity} 
          unit="bar" 
        />
        <TagCard 
          tag={liveValues['boiler.running']} 
          title="Motor Status" 
          icon={Power} 
        />
        
        {/* Static Alarms Status */}
        <div className="glass-card p-6 flex flex-col justify-between border-accent-red/20">
          <div className="flex justify-between items-start">
             <div className="p-3 bg-accent-red/10 rounded-xl">
               <ShieldAlert className="w-6 h-6 text-accent-red" />
             </div>
             <div className="px-2 py-1 bg-accent-red/20 rounded text-[10px] font-bold text-accent-red uppercase tracking-wider">Active</div>
          </div>
          <div>
            <p className="text-sm text-white/60 font-medium">Active Alarms</p>
            <p className="text-3xl font-bold mt-1 text-accent-red">03</p>
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* PLC Status List */}
        <div className="lg:col-span-1 glass-card p-6">
          <div className="flex items-center gap-2 mb-6">
             <Cpu className="w-5 h-5 text-primary" />
             <h2 className="font-bold">Managed Controllers</h2>
          </div>
          <div className="space-y-4">
             <div className="flex items-center justify-between p-4 bg-white/5 rounded-xl border border-white/5">
                <div className="flex items-center gap-3">
                   <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center font-bold text-primary">S7</div>
                   <div>
                      <p className="font-semibold">Boiler PLC 01</p>
                      <p className="text-xs text-white/40">192.168.1.10 • Polling: 500ms</p>
                   </div>
                </div>
                <div className="text-accent-green text-xs font-bold px-2 py-1 bg-accent-green/10 rounded">ONLINE</div>
             </div>
             {/* Disabled mock PLC */}
             <div className="flex items-center justify-between p-4 bg-white/[0.02] rounded-xl border border-white/[0.02] grayscale opacity-50">
                <div className="flex items-center gap-3">
                   <div className="w-10 h-10 bg-white/10 rounded-lg flex items-center justify-center font-bold text-white/40">S7</div>
                   <div>
                      <p className="font-semibold">Packing PLC 01</p>
                      <p className="text-xs text-white/40">192.168.1.11 • Polling: 1s</p>
                   </div>
                </div>
                <div className="text-white/40 text-xs font-bold px-2 py-1 bg-white/10 rounded">OFFLINE</div>
             </div>
          </div>
        </div>

        {/* Placeholder for Trend visualization */}
        <div className="lg:col-span-2 glass-card p-6 min-h-[400px] flex flex-col">
          <div className="flex items-center justify-between mb-8">
             <div className="flex items-center gap-2">
                <Activity className="w-5 h-5 text-primary" />
                <h2 className="font-bold">Real-time Performance</h2>
             </div>
             <div className="flex gap-2">
                <button className="px-3 py-1 bg-primary text-xs font-bold rounded-lg">LIVE</button>
                <button className="px-3 py-1 bg-white/5 text-xs font-bold rounded-lg border border-white/10">HISTORICAL</button>
             </div>
          </div>
          <div className="flex-grow flex items-center justify-center border-2 border-dashed border-white/5 rounded-2xl">
             <div className="text-center">
                <Activity className="w-12 h-12 text-white/10 mx-auto mb-4" />
                <p className="text-white/20 text-sm">Select a tag to visualize trend data</p>
             </div>
          </div>
        </div>
      </div>
    </main>
  );
}
