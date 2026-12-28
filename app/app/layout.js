import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/figtree';
import './globals.css';
import {Shell} from '../components/Shell.js';

export const metadata={title:'Gular: a launchpad for coins backed by stock',description:'Shops launch their own stock backed coin on Meteora. Customers earn it when they buy something, and nobody can buy it. A devnet demo with test money.'};
export const viewport={width:'device-width',initialScale:1,themeColor:'#0B3A39'};
export default function Layout({children}){ return <html lang="en"><body><Shell>{children}</Shell></body></html> }
