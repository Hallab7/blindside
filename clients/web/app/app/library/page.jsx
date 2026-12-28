import Link from 'next/link';
import {privateRead} from '../../../lib/private-api';
import Library from './library';
export default async function Page(){
  return <main className="workspace shell stack" id="main"><Link href="/app">← My sessions</Link><h1>Film library</h1><Library data={await privateRead('library')} /></main>;
}
