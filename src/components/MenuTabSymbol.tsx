import { Layers, Upload, UserRound } from 'lucide-react';
export default function MenuTabSymbol({label}:{label:string}) {
  const Icon = label.toLowerCase()==='scenes' ? Layers : label.toLowerCase()==='export' ? Upload : UserRound;
  return <Icon size={14} strokeWidth={1.6} aria-hidden="true" />;
}
