import './style.css'
import { MonetRenderer } from './engine/renderer'
import { mountApp } from './ui/app'

const root = document.querySelector<HTMLDivElement>('#app')!
mountApp(root, new MonetRenderer()).catch(console.error)
