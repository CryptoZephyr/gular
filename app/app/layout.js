import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/figtree';
import './globals.css';
import {Shell} from '../components/Shell.js';

export const metadata={title:"Gular: the launchpad for coins you can't buy, only earn",description:"Shop. Earn the coin. Swap it for stock. Every coin launched on Meteora through Gular has a stock behind it. A devnet demo with test money."};
export const viewport={width:'device-width',initialScale:1,themeColor:'#0B3A39'};
export default function Layout({children}){ return <html lang="en"><body><Shell>{children}</Shell></body></html> }
