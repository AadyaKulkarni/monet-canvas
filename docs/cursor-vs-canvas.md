# Monet cursor and Monet canvas compared

| | Canvas (website) | Cursor (extension) |
| --- | --- | --- |
| Where you paint | A square canvas | Over any page |
| When paint appears | Live draft, whole picture repainted | When you lift the brush, that mark only |
| Neural network | Yes, for colour and light | No |
| Download | 6.8 MB model plus the ONNX runtime | 11 kB of script |
| Time, on a 2-core test machine without a GPU | About 0.9 to 1.6 s for a full painting | Up to 0.6 s for a mark about 1,000 px long |
| Freezes while painting | No, it runs in a worker | Briefly, it runs in the page |
| Setup | Open a link | Install the extension |
| Undo | Yes | No, only Clear |

**The canvas is better for making a picture.** The whole image is repainted together, bare paper is filled in, and there is nothing to install.

**The cursor is more immediate and more fun.** Each mark turns into paint as you lift the brush, and later marks sit on top of earlier ones as real paint does.

Which one people prefer has not been tested yet. Ask the blind-test volunteers to try both.
