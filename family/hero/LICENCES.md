# Folio | production notes

The hand-built characters use original geometry, a procedural colour atlas and the joint contract supplied by Mike. Gemini provided the original comparison art. No X imagery, third-party character mesh or copied brand artwork entered the model. The GLBs contain no Blender, model weights or engine code. This private delivery does not grant publication approval.

## Tools and reconstruction study

- [Blender](https://www.blender.org/about/license/) and its Python interface use the GPL. Distribution of Blender or modified program code has copyleft obligations. The exported artwork is separate.
- [Pillow](https://github.com/python-pillow/Pillow/blob/main/LICENSE) uses MIT-CMU terms allowing use and modification with notices preserved when redistributing the software.
- The [Shap-E image model](https://huggingface.co/openai/shap-e-img2img) and [upstream code](https://github.com/openai/shap-e/blob/main/LICENSE) specify MIT. They permit commercial use and modification with the copyright and permission notices retained in copies or substantial portions of the software.
- [Diffusers](https://github.com/huggingface/diffusers), [Transformers](https://github.com/huggingface/transformers), [Accelerate](https://github.com/huggingface/accelerate), [Hub](https://github.com/huggingface/huggingface_hub/blob/main/LICENSE) and [Safetensors](https://github.com/huggingface/safetensors/blob/main/LICENSE) use Apache 2.0. Use and changes are permitted. Preserve the license and applicable notices, mark modifications and observe patent conditions when distributing those tools.
- [PyTorch](https://github.com/pytorch/pytorch/blob/main/LICENSE) permits use and modification with BSD-style notice and non-endorsement conditions. Its license also lists third-party components. [Trimesh](https://github.com/mikedh/trimesh) uses MIT.
- [TripoSR](https://github.com/VAST-AI-Research/TripoSR) was considered but not selected. Its additional compilation and background-removal dependencies are unnecessary for the Shap-E comparison.

These notes cover the named tools and model. They do not certify every transitive dependency for redistribution. Do not bundle the runtime, tools or weights. Keep the comparison separate from the hand-built deliverables.
