import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/figtree';
import './globals.css';
import {Shell} from '../components/Shell.js';

export const metadata={title:'Gular: earn coins backed by stock',description:'Buy something, get a coin with stock in it, swap it back whenever you like. A devnet demo with test money.'};
export const viewport={width:'device-width',initialScale:1,themeColor:'#0B3A39'};
export default function Layout({children}){ return <html lang="en"><body><Shell>{children}</Shell></body></html> }
