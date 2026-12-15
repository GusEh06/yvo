
b=open('boards5.py').read()
b=b.replace("body{padding:36px;display:flex;gap:28px;width:1752px}","html{background:#FFF4F7}body{padding:36px;display:flex;gap:28px;width:1752px;box-sizing:border-box;font-family:Figtree,sans-serif}")
i=b.index("im=Image.open('/workspace/yvo-branding/boards/components.png')"); j=b.index("# ---- hero")
b=b[:i]+"Image.open('/workspace/yvo-branding/boards/components.png').convert('RGB').crop((0,0,1752,1245)).save('/workspace/yvo-branding/boards/components.png')\n"+b[j:]
b=b.replace("'--window-size=1752,1500'","'--window-size=1752,1600'").replace("page('palette',1680,660","page('palette',1680,610")
open('boards5.py','w').write(b)
